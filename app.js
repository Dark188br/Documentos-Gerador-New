// ========================================
// SISTEMA RP RIO DE JANEIRO
// ========================================

// ⚙️ CONFIGURAÇÕES DO DISCORD WEBHOOK
// Substitua a URL abaixo pela sua webhook URL do Discord
const DISCORD_CONFIG = {
    enabled: false, // Mude para true quando adicionar sua webhook
    webhookUrl: 'https://discord.com/api/webhooks/SEU_ID/SEU_TOKEN',
    enabledEvents: {
        login: true,
        logout: true,
        documentCreate: true,
        documentEdit: true,
        documentDelete: true,
        criticalActions: true
    },
    botName: '🏙️ Sistema RP RJ',
    botAvatar: 'https://i.imgur.com/4M34hi2.png'
};

// Configuração de usuários (em produção, usar backend real)
const USERS = {
    'dono': { password: '123456', role: 'dono', name: 'Administrador' },
    'adm': { password: '123456', role: 'adm', name: 'ADM 01' },
    'mod': { password: '123456', role: 'moderador', name: 'Moderador 01' },
    'staff': { password: '123456', role: 'staff', name: 'Staff 01' }
};

// Estado da aplicação
let currentUser = null;
let loginAttempts = 3;
let sessionTimeout = null;
const SESSION_DURATION = 30 * 60 * 1000; // 30 minutos

// ========================================
// INICIALIZAÇÃO
// ========================================

document.addEventListener('DOMContentLoaded', () => {
    initializeApp();
    setupEventListeners();
    updateClock();
    setInterval(updateClock, 1000);
});

function initializeApp() {
    // Verificar se há sessão ativa
    const savedSession = localStorage.getItem('currentSession');
    if (savedSession) {
        const session = JSON.parse(savedSession);
        const sessionAge = Date.now() - session.timestamp;
        
        if (sessionAge < SESSION_DURATION) {
            currentUser = session.user;
            showDashboard();
            resetSessionTimeout();
        } else {
            localStorage.removeItem('currentSession');
        }
    }
    
    // Inicializar banco de dados se não existir
    if (!localStorage.getItem('documents')) {
        localStorage.setItem('documents', JSON.stringify([]));
    }
    if (!localStorage.getItem('citizens')) {
        localStorage.setItem('citizens', JSON.stringify([]));
    }
    if (!localStorage.getItem('vehicles')) {
        localStorage.setItem('vehicles', JSON.stringify([]));
    }
    if (!localStorage.getItem('logs')) {
        localStorage.setItem('logs', JSON.stringify([]));
    }
}

// ========================================
// EVENT LISTENERS
// ========================================

function setupEventListeners() {
    // Login
    document.getElementById('loginForm').addEventListener('submit', handleLogin);
    
    // Logout
    document.getElementById('logoutBtn').addEventListener('click', handleLogout);
    
    // Menu de navegação
    document.querySelectorAll('.menu a').forEach(link => {
        link.addEventListener('click', handleNavigation);
    });
    
    // Alternador de tema
    document.getElementById('themeToggle').addEventListener('click', toggleTheme);
    
    // Botões de documento
    document.querySelectorAll('.doc-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const docType = e.currentTarget.dataset.doc;
            showDocumentForm(docType);
        });
    });
    
    // Botões de novo cidadão/veículo
    document.getElementById('newCitizenBtn')?.addEventListener('click', showNewCitizenForm);
    document.getElementById('newVehicleBtn')?.addEventListener('click', showNewVehicleForm);
    
    // Busca
    document.getElementById('searchBtn')?.addEventListener('click', performSearch);
    document.getElementById('searchInput')?.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') performSearch();
    });
    
    // Limpar logs
    document.getElementById('clearLogsBtn')?.addEventListener('click', clearLogs);
    
    // Modal
    document.querySelector('.modal-close')?.addEventListener('click', closeModal);
    
    // Atalhos de teclado
    document.addEventListener('keydown', handleKeyboardShortcuts);
    
    // Resetar timeout em atividade
    document.addEventListener('mousemove', resetSessionTimeout);
    document.addEventListener('keypress', resetSessionTimeout);
}

// ========================================
// AUTENTICAÇÃO
// ========================================

function handleLogin(e) {
    e.preventDefault();
    
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    const errorElement = document.getElementById('loginError');
    
    if (loginAttempts <= 0) {
        errorElement.textContent = 'Sistema bloqueado. Contate o administrador.';
        return;
    }
    
    if (USERS[username] && USERS[username].password === password) {
        currentUser = {
            username: username,
            role: USERS[username].role,
            name: USERS[username].name
        };
        
        // Salvar sessão
        const session = {
            user: currentUser,
            timestamp: Date.now()
        };
        localStorage.setItem('currentSession', JSON.stringify(session));
        
        // Log de login
        addLog('login', `Usuário ${currentUser.name} (${currentUser.role}) fez login`);
        
        // Notificar Discord
        sendDiscordNotification('login', {
            user: currentUser.name,
            role: currentUser.role
        });
        
        // Resetar tentativas
        loginAttempts = 3;
        document.getElementById('attemptsLeft').textContent = loginAttempts;
        
        showDashboard();
    } else {
        loginAttempts--;
        document.getElementById('attemptsLeft').textContent = loginAttempts;
        errorElement.textContent = `Credenciais inválidas. Tentativas restantes: ${loginAttempts}`;
        
        if (loginAttempts === 0) {
            errorElement.textContent = 'Sistema bloqueado por segurança.';
            document.getElementById('loginForm').querySelector('button').disabled = true;
        }
    }
}

function handleLogout() {
    addLog('logout', `Usuário ${currentUser.name} (${currentUser.role}) saiu do sistema`);
    
    // Notificar Discord
    sendDiscordNotification('logout', {
        user: currentUser.name,
        role: currentUser.role
    });
    
    localStorage.removeItem('currentSession');
    currentUser = null;
    clearTimeout(sessionTimeout);
    
    document.getElementById('dashboardScreen').classList.remove('active');
    document.getElementById('loginScreen').classList.add('active');
    
    showToast('Logout realizado com sucesso', 'success');
}

function resetSessionTimeout() {
    if (!currentUser) return;
    
    clearTimeout(sessionTimeout);
    sessionTimeout = setTimeout(() => {
        showToast('Sessão expirada por inatividade', 'warning');
        handleLogout();
    }, SESSION_DURATION);
}

// ========================================
// DASHBOARD
// ========================================

function showDashboard() {
    document.getElementById('loginScreen').classList.remove('active');
    document.getElementById('dashboardScreen').classList.add('active');
    
    // Atualizar informações do usuário
    document.getElementById('currentUser').textContent = currentUser.name;
    document.getElementById('currentRole').textContent = currentUser.role.toUpperCase();
    
    // Configurar menu baseado em permissões
    configureMenuPermissions();
    
    // Atualizar estatísticas
    updateDashboardStats();
    
    // Carregar documentos recentes
    loadRecentDocuments();
    
    resetSessionTimeout();
}

function configureMenuPermissions() {
    const logsMenu = document.getElementById('menuLogs');
    
    // Apenas Dono e ADM podem ver logs
    if (currentUser.role === 'dono' || currentUser.role === 'adm') {
        logsMenu.style.display = 'block';
    } else {
        logsMenu.style.display = 'none';
    }
}

function updateDashboardStats() {
    const documents = getDocuments();
    const citizens = getCitizens();
    const vehicles = getVehicles();
    
    const warrants = documents.filter(doc => 
        (doc.type === 'mandado-prisao' || doc.type === 'mandado-busca') && 
        doc.status === 'ativo'
    );
    
    document.getElementById('totalDocs').textContent = documents.length;
    document.getElementById('totalCitizens').textContent = citizens.length;
    document.getElementById('totalVehicles').textContent = vehicles.length;
    document.getElementById('totalWarrants').textContent = warrants.length;
    
    // Atualizar gráficos
    updateCharts();
}

function updateCharts() {
    createDocTypeChart();
    createActivityChart();
}

function createDocTypeChart() {
    const documents = getDocuments();
    const typeCounts = {};
    
    documents.forEach(doc => {
        const title = getDocumentTitle(doc.type);
        typeCounts[title] = (typeCounts[title] || 0) + 1;
    });
    
    const canvas = document.getElementById('docsTypeChart');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    const entries = Object.entries(typeCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);
    
    if (entries.length === 0) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = 'var(--text-secondary)';
        ctx.textAlign = 'center';
        ctx.font = '14px sans-serif';
        ctx.fillText('Nenhum documento criado', canvas.width / 2, canvas.height / 2);
        return;
    }
    
    drawBarChart(ctx, canvas, entries);
}

function createActivityChart() {
    const logs = getLogs();
    const last7Days = getLast7Days();
    const activityByDay = {};
    
    last7Days.forEach(day => {
        activityByDay[day] = 0;
    });
    
    logs.forEach(log => {
        const logDate = new Date(log.timestamp).toLocaleDateString('pt-BR');
        if (activityByDay.hasOwnProperty(logDate)) {
            activityByDay[logDate]++;
        }
    });
    
    const canvas = document.getElementById('activityChart');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    const entries = Object.entries(activityByDay);
    
    drawLineChart(ctx, canvas, entries);
}

function getLast7Days() {
    const days = [];
    for (let i = 6; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        days.push(date.toLocaleDateString('pt-BR'));
    }
    return days;
}

function drawBarChart(ctx, canvas, data) {
    const width = canvas.width;
    const height = canvas.height;
    const padding = 40;
    const chartWidth = width - padding * 2;
    const chartHeight = height - padding * 2;
    
    ctx.clearRect(0, 0, width, height);
    
    const maxValue = Math.max(...data.map(d => d[1]));
    const barWidth = chartWidth / data.length - 10;
    
    // Desenhar barras
    data.forEach((entry, index) => {
        const [label, value] = entry;
        const barHeight = (value / maxValue) * chartHeight;
        const x = padding + index * (barWidth + 10);
        const y = height - padding - barHeight;
        
        // Barra
        ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--primary-color');
        ctx.fillRect(x, y, barWidth, barHeight);
        
        // Valor
        ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text-primary');
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(value, x + barWidth / 2, y - 5);
        
        // Label
        ctx.save();
        ctx.translate(x + barWidth / 2, height - padding + 10);
        ctx.rotate(-Math.PI / 4);
        ctx.textAlign = 'right';
        ctx.fillText(label.substring(0, 15), 0, 0);
        ctx.restore();
    });
}

function drawLineChart(ctx, canvas, data) {
    const width = canvas.width;
    const height = canvas.height;
    const padding = 40;
    const chartWidth = width - padding * 2;
    const chartHeight = height - padding * 2;
    
    ctx.clearRect(0, 0, width, height);
    
    if (data.length === 0) return;
    
    const maxValue = Math.max(...data.map(d => d[1]), 1);
    const stepX = chartWidth / (data.length - 1 || 1);
    
    // Desenhar linha
    ctx.beginPath();
    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--primary-color');
    ctx.lineWidth = 3;
    
    data.forEach((entry, index) => {
        const [label, value] = entry;
        const x = padding + index * stepX;
        const y = height - padding - (value / maxValue) * chartHeight;
        
        if (index === 0) {
            ctx.moveTo(x, y);
        } else {
            ctx.lineTo(x, y);
        }
        
        // Pontos
        ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--primary-color');
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
        
        // Valores
        ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text-primary');
        ctx.font = '11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(value, x, y - 10);
        
        // Labels
        ctx.save();
        ctx.translate(x, height - padding + 10);
        ctx.rotate(-Math.PI / 4);
        ctx.textAlign = 'right';
        ctx.fillText(label.substring(0, 5), 0, 0);
        ctx.restore();
    });
    
    ctx.stroke();
}

function loadRecentDocuments() {
    const documents = getDocuments();
    const recent = documents.slice(-5).reverse();
    const container = document.getElementById('recentDocs');
    
    if (recent.length === 0) {
        container.innerHTML = '<p style="color: var(--text-secondary);">Nenhum documento criado ainda.</p>';
        return;
    }
    
    container.innerHTML = recent.map(doc => `
        <div class="doc-item">
            <div class="doc-info">
                <h4>${getDocumentTitle(doc.type)} #${doc.protocol}</h4>
                <p>${doc.citizenName || doc.subject || 'Sem título'} - ${formatDate(doc.createdAt)}</p>
                <small>Criado por: ${doc.createdBy}</small>
            </div>
            <div class="doc-actions">
                <button class="btn-view" onclick="viewDocument('${doc.id}')">👁️ Ver</button>
                ${canEdit() ? `<button class="btn-edit" onclick="editDocument('${doc.id}')">✏️ Editar</button>` : ''}
                ${canDelete() ? `<button class="btn-delete" onclick="deleteDocument('${doc.id}')">🗑️ Apagar</button>` : ''}
                <button class="btn-export" onclick="exportDocument('${doc.id}')">📥 Exportar</button>
            </div>
        </div>
    `).join('');
}

// ========================================
// NAVEGAÇÃO
// ========================================

function handleNavigation(e) {
    e.preventDefault();
    
    const page = e.currentTarget.dataset.page;
    
    // Atualizar menu ativo
    document.querySelectorAll('.menu a').forEach(link => {
        link.classList.remove('active');
    });
    e.currentTarget.classList.add('active');
    
    // Atualizar páginas
    document.querySelectorAll('.page').forEach(p => {
        p.classList.remove('active');
    });
    document.getElementById(`${page}Page`).classList.add('active');
    
    // Atualizar título
    document.getElementById('pageTitle').textContent = getTitleForPage(page);
    
    // Carregar dados específicos da página
    loadPageData(page);
}

function getTitleForPage(page) {
    const titles = {
        'dashboard': 'Dashboard',
        'documents': 'Documentos',
        'citizens': 'Cidadãos',
        'vehicles': 'Veículos',
        'search': 'Buscar',
        'logs': 'Logs do Sistema',
        'help': 'Ajuda'
    };
    return titles[page] || 'Sistema RP RJ';
}

function loadPageData(page) {
    switch(page) {
        case 'dashboard':
            updateDashboardStats();
            loadRecentDocuments();
            break;
        case 'citizens':
            loadCitizensList();
            break;
        case 'vehicles':
            loadVehiclesList();
            break;
        case 'logs':
            loadLogs();
            break;
    }
}

// ========================================
// DOCUMENTOS
// ========================================

function showDocumentForm(docType) {
    const container = document.getElementById('docFormContainer');
    const forms = {
        'rg': generateRGForm,
        'cpf': generateCPFForm,
        'cnh': generateCNHForm,
        'mandado-prisao': generateMandadoPrisaoForm,
        'mandado-busca': generateMandadoBuscaForm,
        'bo': generateBOForm,
        'prisao-flagrante': generatePrisaoFlagranteForm,
        'multa': generateMultaForm,
        'ficha-criminal': generateFichaCriminalForm,
        'obito': generateObitoForm
    };
    
    if (forms[docType]) {
        container.innerHTML = forms[docType]();
        addLog('acesso', `${currentUser.name} acessou formulário de ${getDocumentTitle(docType)}`);
    }
}

function generateRGForm() {
    return `
        <h3>🪪 Novo RG RP</h3>
        <form onsubmit="saveDocument(event, 'rg')">
            <div class="form-group">
                <label>Nome Completo *</label>
                <input type="text" name="fullName" required>
            </div>
            <div class="form-group">
                <label>Data de Nascimento *</label>
                <input type="date" name="birthDate" required>
            </div>
            <div class="form-group">
                <label>Filiação *</label>
                <input type="text" name="parents" placeholder="Nome do pai e da mãe" required>
            </div>
            <div class="form-group">
                <label>Naturalidade *</label>
                <input type="text" name="birthPlace" required>
            </div>
            <div class="form-group">
                <label>CPF RP *</label>
                <input type="text" name="cpf" placeholder="000.000.000-00" required>
            </div>
            <button type="submit" class="btn btn-primary">Gerar RG</button>
        </form>
    `;
}

function generateCPFForm() {
    return `
        <h3>📋 Novo CPF RP</h3>
        <form onsubmit="saveDocument(event, 'cpf')">
            <div class="form-group">
                <label>Nome Completo *</label>
                <input type="text" name="fullName" required>
            </div>
            <div class="form-group">
                <label>Data de Nascimento *</label>
                <input type="date" name="birthDate" required>
            </div>
            <div class="form-group">
                <label>Número CPF *</label>
                <input type="text" name="cpfNumber" placeholder="000.000.000-00" required>
            </div>
            <button type="submit" class="btn btn-primary">Gerar CPF</button>
        </form>
    `;
}

function generateCNHForm() {
    return `
        <h3>🚗 Nova CNH RP</h3>
        <form onsubmit="saveDocument(event, 'cnh')">
            <div class="form-group">
                <label>Nome Completo *</label>
                <input type="text" name="fullName" required>
            </div>
            <div class="form-group">
                <label>CPF RP *</label>
                <input type="text" name="cpf" required>
            </div>
            <div class="form-group">
                <label>Categoria *</label>
                <select name="category" required>
                    <option value="A">A - Motocicletas</option>
                    <option value="B">B - Automóveis</option>
                    <option value="AB">AB - A + B</option>
                    <option value="C">C - Veículos de carga</option>
                    <option value="D">D - Ônibus</option>
                    <option value="E">E - Veículos articulados</option>
                </select>
            </div>
            <div class="form-group">
                <label>Data de Emissão *</label>
                <input type="date" name="issueDate" required>
            </div>
            <div class="form-group">
                <label>Validade *</label>
                <input type="date" name="expiryDate" required>
            </div>
            <button type="submit" class="btn btn-primary">Gerar CNH</button>
        </form>
    `;
}

function generateMandadoPrisaoForm() {
    return `
        <h3>⚖️ Mandado de Prisão</h3>
        <form onsubmit="saveDocument(event, 'mandado-prisao')">
            <div class="form-group">
                <label>Nome do Acusado *</label>
                <input type="text" name="accusedName" required>
            </div>
            <div class="form-group">
                <label>CPF RP *</label>
                <input type="text" name="cpf" required>
            </div>
            <div class="form-group">
                <label>Crime *</label>
                <textarea name="crime" rows="3" required></textarea>
            </div>
            <div class="form-group">
                <label>Tipo de Prisão *</label>
                <select name="prisonType" required>
                    <option value="temporaria">Temporária</option>
                    <option value="preventiva">Preventiva</option>
                    <option value="definitiva">Definitiva</option>
                </select>
            </div>
            <div class="form-group">
                <label>Juiz Responsável *</label>
                <input type="text" name="judge" required>
            </div>
            <button type="submit" class="btn btn-primary">Emitir Mandado</button>
        </form>
    `;
}

function generateMandadoBuscaForm() {
    return `
        <h3>🔍 Mandado de Busca</h3>
        <form onsubmit="saveDocument(event, 'mandado-busca')">
            <div class="form-group">
                <label>Endereço *</label>
                <input type="text" name="address" required>
            </div>
            <div class="form-group">
                <label>Motivo *</label>
                <textarea name="reason" rows="3" required></textarea>
            </div>
            <div class="form-group">
                <label>Objetos Procurados *</label>
                <textarea name="objects" rows="3" required></textarea>
            </div>
            <div class="form-group">
                <label>Juiz Responsável *</label>
                <input type="text" name="judge" required>
            </div>
            <button type="submit" class="btn btn-primary">Emitir Mandado</button>
        </form>
    `;
}

function generateBOForm() {
    return `
        <h3>🚨 Boletim de Ocorrência</h3>
        <form onsubmit="saveDocument(event, 'bo')">
            <div class="form-group">
                <label>Tipo de Ocorrência *</label>
                <select name="type" required>
                    <option value="furto">Furto</option>
                    <option value="roubo">Roubo</option>
                    <option value="agressao">Agressão</option>
                    <option value="acidente">Acidente de Trânsito</option>
                    <option value="outros">Outros</option>
                </select>
            </div>
            <div class="form-group">
                <label>Local *</label>
                <input type="text" name="location" required>
            </div>
            <div class="form-group">
                <label>Data e Hora *</label>
                <input type="datetime-local" name="occurrenceDate" required>
            </div>
            <div class="form-group">
                <label>Relato *</label>
                <textarea name="report" rows="5" required></textarea>
            </div>
            <div class="form-group">
                <label>Vítima</label>
                <input type="text" name="victim">
            </div>
            <div class="form-group">
                <label>Suspeito</label>
                <input type="text" name="suspect">
            </div>
            <button type="submit" class="btn btn-primary">Registrar B.O.</button>
        </form>
    `;
}

function generatePrisaoFlagranteForm() {
    return `
        <h3>🚔 Auto de Prisão em Flagrante</h3>
        <form onsubmit="saveDocument(event, 'prisao-flagrante')">
            <div class="form-group">
                <label>Nome do Preso *</label>
                <input type="text" name="prisonerName" required>
            </div>
            <div class="form-group">
                <label>CPF RP *</label>
                <input type="text" name="cpf" required>
            </div>
            <div class="form-group">
                <label>Crime Flagrado *</label>
                <textarea name="crime" rows="3" required></textarea>
            </div>
            <div class="form-group">
                <label>Local da Prisão *</label>
                <input type="text" name="location" required>
            </div>
            <div class="form-group">
                <label>Oficial Responsável *</label>
                <input type="text" name="officer" required>
            </div>
            <div class="form-group">
                <label>Testemunhas</label>
                <textarea name="witnesses" rows="2"></textarea>
            </div>
            <button type="submit" class="btn btn-primary">Registrar Prisão</button>
        </form>
    `;
}

function generateMultaForm() {
    return `
        <h3>💰 Multa de Trânsito</h3>
        <form onsubmit="saveDocument(event, 'multa')">
            <div class="form-group">
                <label>Infração *</label>
                <select name="infraction" required>
                    <option value="excesso-velocidade">Excesso de Velocidade</option>
                    <option value="avancar-sinal">Avançar Sinal Vermelho</option>
                    <option value="direcao-perigosa">Direção Perigosa</option>
                    <option value="estacionamento">Estacionamento Irregular</option>
                    <option value="outros">Outros</option>
                </select>
            </div>
            <div class="form-group">
                <label>Condutor *</label>
                <input type="text" name="driver" required>
            </div>
            <div class="form-group">
                <label>Placa do Veículo *</label>
                <input type="text" name="plate" required>
            </div>
            <div class="form-group">
                <label>Valor da Multa *</label>
                <input type="number" name="amount" step="0.01" required>
            </div>
            <div class="form-group">
                <label>Local *</label>
                <input type="text" name="location" required>
            </div>
            <div class="form-group">
                <label>Agente de Trânsito *</label>
                <input type="text" name="agent" required>
            </div>
            <button type="submit" class="btn btn-primary">Emitir Multa</button>
        </form>
    `;
}

function generateFichaCriminalForm() {
    return `
        <h3>📊 Ficha Criminal</h3>
        <form onsubmit="saveDocument(event, 'ficha-criminal')">
            <div class="form-group">
                <label>Nome Completo *</label>
                <input type="text" name="fullName" required>
            </div>
            <div class="form-group">
                <label>CPF RP *</label>
                <input type="text" name="cpf" required>
            </div>
            <div class="form-group">
                <label>Antecedentes Criminais *</label>
                <textarea name="records" rows="5" required></textarea>
            </div>
            <div class="form-group">
                <label>Status *</label>
                <select name="status" required>
                    <option value="limpo">Ficha Limpa</option>
                    <option value="processos">Com Processos</option>
                    <option value="condenado">Condenado</option>
                </select>
            </div>
            <button type="submit" class="btn btn-primary">Gerar Ficha</button>
        </form>
    `;
}

function generateObitoForm() {
    return `
        <h3>⚰️ Registro de Óbito RP</h3>
        <form onsubmit="saveDocument(event, 'obito')">
            <div class="form-group">
                <label>Nome do Falecido *</label>
                <input type="text" name="deceasedName" required>
            </div>
            <div class="form-group">
                <label>CPF RP *</label>
                <input type="text" name="cpf" required>
            </div>
            <div class="form-group">
                <label>Data do Óbito *</label>
                <input type="date" name="deathDate" required>
            </div>
            <div class="form-group">
                <label>Local *</label>
                <input type="text" name="location" required>
            </div>
            <div class="form-group">
                <label>Causa *</label>
                <textarea name="cause" rows="3" required></textarea>
            </div>
            <div class="form-group">
                <label>Médico Responsável *</label>
                <input type="text" name="doctor" required>
            </div>
            <button type="submit" class="btn btn-primary">Registrar Óbito</button>
        </form>
    `;
}

function saveDocument(event, type) {
    event.preventDefault();
    
    const formData = new FormData(event.target);
    const data = Object.fromEntries(formData);
    
    const document = {
        id: generateId(),
        protocol: generateProtocol(),
        type: type,
        ...data,
        citizenName: data.fullName || data.accusedName || data.prisonerName || data.deceasedName,
        status: 'ativo',
        createdBy: currentUser.name,
        createdByRole: currentUser.role,
        createdAt: new Date().toISOString()
    };
    
    const documents = getDocuments();
    documents.push(document);
    saveDocuments(documents);
    
    addLog('criacao', `${currentUser.name} criou ${getDocumentTitle(type)} #${document.protocol}`);
    
    // Notificar Discord
    sendDiscordNotification('documentCreate', {
        documentType: getDocumentTitle(type),
        protocol: document.protocol,
        createdBy: currentUser.name,
        role: currentUser.role,
        subject: document.citizenName || 'Sem assunto'
    });
    
    showToast(`${getDocumentTitle(type)} criado com sucesso! Protocolo: ${document.protocol}`, 'success');
    
    event.target.reset();
    updateDashboardStats();
    loadRecentDocuments();
}

function viewDocument(id) {
    const doc = getDocuments().find(d => d.id === id);
    if (!doc) return;
    
    const editHistoryHtml = doc.editHistory && doc.editHistory.length > 0 ? `
        <div style="background: var(--bg-tertiary); padding: 1rem; border-radius: 8px; margin-top: 1rem;">
            <h4>📝 Histórico de Edições</h4>
            ${doc.editHistory.map(edit => `
                <div style="margin-top: 0.5rem; padding: 0.5rem; background: var(--bg-secondary); border-radius: 4px;">
                    <small>
                        <strong>${edit.editedBy}</strong> editou em ${formatDate(edit.editedAt)}
                        <br>Campos alterados: ${edit.changes.join(', ') || 'N/A'}
                    </small>
                </div>
            `).join('')}
        </div>
    ` : '';
    
    const modalBody = document.getElementById('modalBody');
    modalBody.innerHTML = `
        <h2>${getDocumentTitle(doc.type)}</h2>
        <div style="background: var(--bg-secondary); padding: 1rem; border-radius: 8px; margin: 1rem 0;">
            <p><strong>Protocolo:</strong> ${doc.protocol}</p>
            <p><strong>Status:</strong> <span style="color: ${doc.status === 'ativo' ? 'var(--success-color)' : 'var(--danger-color)'};">${doc.status.toUpperCase()}</span></p>
            <p><strong>Criado por:</strong> ${doc.createdBy} (${doc.createdByRole})</p>
            <p><strong>Data de criação:</strong> ${formatDate(doc.createdAt)}</p>
            ${doc.editedBy ? `<p><strong>Última edição:</strong> ${doc.editedBy} em ${formatDate(doc.editedAt)}</p>` : ''}
        </div>
        <div style="margin-top: 1rem;">
            ${Object.entries(doc).filter(([key]) => 
                !['id', 'protocol', 'type', 'status', 'createdBy', 'createdByRole', 'createdAt', 'editedBy', 'editedAt', 'editHistory', 'citizenName'].includes(key)
            ).map(([key, value]) => `
                <p><strong>${formatFieldName(key)}:</strong> ${value}</p>
            `).join('')}
        </div>
        ${editHistoryHtml}
    `;
    
    showModal();
    addLog('visualizacao', `${currentUser.name} visualizou ${getDocumentTitle(doc.type)} #${doc.protocol}`);
}

function editDocument(id) {
    if (!canEdit()) {
        showToast('Apenas o Dono pode editar documentos', 'error');
        return;
    }
    
    const doc = getDocuments().find(d => d.id === id);
    if (!doc) {
        showToast('Documento não encontrado', 'error');
        return;
    }
    
    const modalBody = document.getElementById('modalBody');
    modalBody.innerHTML = generateEditForm(doc);
    showModal();
    
    addLog('edicao', `${currentUser.name} iniciou edição de ${getDocumentTitle(doc.type)} #${doc.protocol}`);
}

function generateEditForm(doc) {
    const fields = getEditableFields(doc);
    
    return `
        <h2>✏️ Editar ${getDocumentTitle(doc.type)}</h2>
        <div style="background: var(--warning-color); color: white; padding: 1rem; border-radius: 8px; margin-bottom: 1rem;">
            ⚠️ <strong>Atenção:</strong> Apenas o DONO pode editar documentos. Esta ação será registrada nos logs.
        </div>
        <div style="background: var(--bg-secondary); padding: 1rem; border-radius: 8px; margin-bottom: 1rem;">
            <p><strong>Protocolo:</strong> ${doc.protocol}</p>
            <p><strong>Criado por:</strong> ${doc.createdBy} em ${formatDate(doc.createdAt)}</p>
        </div>
        <form onsubmit="saveEditedDocument(event, '${doc.id}')">
            ${fields.map(field => `
                <div class="form-group">
                    <label>${formatFieldName(field.key)} ${field.required ? '*' : ''}</label>
                    ${generateInputField(field, doc[field.key])}
                </div>
            `).join('')}
            <div style="display: flex; gap: 1rem; margin-top: 1.5rem;">
                <button type="submit" class="btn btn-primary" style="flex: 1;">💾 Salvar Alterações</button>
                <button type="button" onclick="closeModal()" class="btn btn-danger">❌ Cancelar</button>
            </div>
        </form>
    `;
}

function getEditableFields(doc) {
    const commonExclusions = ['id', 'protocol', 'type', 'status', 'createdBy', 'createdByRole', 'createdAt', 'citizenName'];
    
    const fieldConfigs = {
        'rg': [
            { key: 'fullName', required: true, type: 'text' },
            { key: 'birthDate', required: true, type: 'date' },
            { key: 'parents', required: true, type: 'text' },
            { key: 'birthPlace', required: true, type: 'text' },
            { key: 'cpf', required: true, type: 'text' }
        ],
        'cpf': [
            { key: 'fullName', required: true, type: 'text' },
            { key: 'birthDate', required: true, type: 'date' },
            { key: 'cpfNumber', required: true, type: 'text' }
        ],
        'cnh': [
            { key: 'fullName', required: true, type: 'text' },
            { key: 'cpf', required: true, type: 'text' },
            { key: 'category', required: true, type: 'select', options: ['A', 'B', 'AB', 'C', 'D', 'E'] },
            { key: 'issueDate', required: true, type: 'date' },
            { key: 'expiryDate', required: true, type: 'date' }
        ],
        'mandado-prisao': [
            { key: 'accusedName', required: true, type: 'text' },
            { key: 'cpf', required: true, type: 'text' },
            { key: 'crime', required: true, type: 'textarea' },
            { key: 'prisonType', required: true, type: 'select', options: ['temporaria', 'preventiva', 'definitiva'] },
            { key: 'judge', required: true, type: 'text' }
        ],
        'mandado-busca': [
            { key: 'address', required: true, type: 'text' },
            { key: 'reason', required: true, type: 'textarea' },
            { key: 'objects', required: true, type: 'textarea' },
            { key: 'judge', required: true, type: 'text' }
        ],
        'bo': [
            { key: 'type', required: true, type: 'select', options: ['furto', 'roubo', 'agressao', 'acidente', 'outros'] },
            { key: 'location', required: true, type: 'text' },
            { key: 'occurrenceDate', required: true, type: 'datetime-local' },
            { key: 'report', required: true, type: 'textarea' },
            { key: 'victim', required: false, type: 'text' },
            { key: 'suspect', required: false, type: 'text' }
        ],
        'prisao-flagrante': [
            { key: 'prisonerName', required: true, type: 'text' },
            { key: 'cpf', required: true, type: 'text' },
            { key: 'crime', required: true, type: 'textarea' },
            { key: 'location', required: true, type: 'text' },
            { key: 'officer', required: true, type: 'text' },
            { key: 'witnesses', required: false, type: 'textarea' }
        ],
        'multa': [
            { key: 'infraction', required: true, type: 'select', options: ['excesso-velocidade', 'avancar-sinal', 'direcao-perigosa', 'estacionamento', 'outros'] },
            { key: 'driver', required: true, type: 'text' },
            { key: 'plate', required: true, type: 'text' },
            { key: 'amount', required: true, type: 'number' },
            { key: 'location', required: true, type: 'text' },
            { key: 'agent', required: true, type: 'text' }
        ],
        'ficha-criminal': [
            { key: 'fullName', required: true, type: 'text' },
            { key: 'cpf', required: true, type: 'text' },
            { key: 'records', required: true, type: 'textarea' },
            { key: 'status', required: true, type: 'select', options: ['limpo', 'processos', 'condenado'] }
        ],
        'obito': [
            { key: 'deceasedName', required: true, type: 'text' },
            { key: 'cpf', required: true, type: 'text' },
            { key: 'deathDate', required: true, type: 'date' },
            { key: 'location', required: true, type: 'text' },
            { key: 'cause', required: true, type: 'textarea' },
            { key: 'doctor', required: true, type: 'text' }
        ]
    };
    
    return fieldConfigs[doc.type] || Object.keys(doc)
        .filter(key => !commonExclusions.includes(key))
        .map(key => ({ key, required: false, type: 'text' }));
}

function generateInputField(field, value) {
    const commonAttrs = `name="${field.key}" ${field.required ? 'required' : ''}`;
    
    switch(field.type) {
        case 'textarea':
            return `<textarea ${commonAttrs} rows="3" style="width: 100%; padding: 0.75rem; border: 2px solid var(--border-color); border-radius: 8px; background: var(--bg-primary); color: var(--text-primary);">${value || ''}</textarea>`;
        
        case 'select':
            return `
                <select ${commonAttrs} style="width: 100%; padding: 0.75rem; border: 2px solid var(--border-color); border-radius: 8px; background: var(--bg-primary); color: var(--text-primary);">
                    ${field.options.map(opt => `
                        <option value="${opt}" ${value === opt ? 'selected' : ''}>${opt}</option>
                    `).join('')}
                </select>
            `;
        
        case 'number':
            return `<input type="number" ${commonAttrs} value="${value || ''}" step="0.01" style="width: 100%; padding: 0.75rem; border: 2px solid var(--border-color); border-radius: 8px; background: var(--bg-primary); color: var(--text-primary);">`;
        
        case 'date':
        case 'datetime-local':
            return `<input type="${field.type}" ${commonAttrs} value="${value || ''}" style="width: 100%; padding: 0.75rem; border: 2px solid var(--border-color); border-radius: 8px; background: var(--bg-primary); color: var(--text-primary);">`;
        
        default:
            return `<input type="text" ${commonAttrs} value="${value || ''}" style="width: 100%; padding: 0.75rem; border: 2px solid var(--border-color); border-radius: 8px; background: var(--bg-primary); color: var(--text-primary);">`;
    }
}

function saveEditedDocument(event, docId) {
    event.preventDefault();
    
    if (!canEdit()) {
        showToast('Sem permissão para editar', 'error');
        return;
    }
    
    const formData = new FormData(event.target);
    const updatedData = Object.fromEntries(formData);
    
    const documents = getDocuments();
    const docIndex = documents.findIndex(d => d.id === docId);
    
    if (docIndex === -1) {
        showToast('Documento não encontrado', 'error');
        return;
    }
    
    const originalDoc = { ...documents[docIndex] };
    
    // Atualizar documento mantendo metadados originais
    documents[docIndex] = {
        ...documents[docIndex],
        ...updatedData,
        // Atualizar citizenName se houver mudança no nome
        citizenName: updatedData.fullName || updatedData.accusedName || updatedData.prisonerName || updatedData.deceasedName || documents[docIndex].citizenName,
        editedBy: currentUser.name,
        editedAt: new Date().toISOString(),
        editHistory: [
            ...(documents[docIndex].editHistory || []),
            {
                editedBy: currentUser.name,
                editedAt: new Date().toISOString(),
                changes: Object.keys(updatedData).filter(key => originalDoc[key] !== updatedData[key])
            }
        ]
    };
    
    saveDocuments(documents);
    
    addLog('edicao', `${currentUser.name} editou ${getDocumentTitle(documents[docIndex].type)} #${documents[docIndex].protocol}`);
    
    // Notificar Discord
    sendDiscordNotification('documentEdit', {
        documentType: getDocumentTitle(documents[docIndex].type),
        protocol: documents[docIndex].protocol,
        editedBy: currentUser.name,
        role: currentUser.role
    });
    
    showToast('Documento editado com sucesso!', 'success');
    closeModal();
    loadRecentDocuments();
    updateDashboardStats();
}

function deleteDocument(id) {
    if (!canDelete()) {
        showToast('Apenas o Dono pode apagar documentos', 'error');
        return;
    }
    
    if (!confirm('Tem certeza que deseja apagar este documento?')) return;
    
    const documents = getDocuments();
    const doc = documents.find(d => d.id === id);
    const filtered = documents.filter(d => d.id !== id);
    
    saveDocuments(filtered);
    addLog('exclusao', `${currentUser.name} apagou ${getDocumentTitle(doc.type)} #${doc.protocol}`);
    
    // Notificar Discord sobre ação crítica
    sendDiscordNotification('documentDelete', {
        documentType: getDocumentTitle(doc.type),
        protocol: doc.protocol,
        deletedBy: currentUser.name,
        role: currentUser.role
    });
    
    showToast('Documento apagado com sucesso', 'success');
    loadRecentDocuments();
    updateDashboardStats();
}

// ========================================
// CIDADÃOS
// ========================================

function loadCitizensList() {
    const citizens = getCitizens();
    const container = document.getElementById('citizensList');
    
    if (citizens.length === 0) {
        container.innerHTML = '<p style="color: var(--text-secondary); text-align: center; padding: 2rem;">Nenhum cidadão registrado.</p>';
        return;
    }
    
    container.innerHTML = citizens.map(citizen => `
        <div class="data-item">
            <h4>${citizen.name}</h4>
            <p>CPF: ${citizen.cpf} | RG: ${citizen.rg || 'N/A'}</p>
            <p>Data de Nascimento: ${formatDate(citizen.birthDate)}</p>
            <small>Registrado em: ${formatDate(citizen.createdAt)}</small>
        </div>
    `).join('');
}

function showNewCitizenForm() {
    const modalBody = document.getElementById('modalBody');
    modalBody.innerHTML = `
        <h2>Novo Cidadão</h2>
        <form onsubmit="saveCitizen(event)">
            <div class="form-group">
                <label>Nome Completo *</label>
                <input type="text" name="name" required>
            </div>
            <div class="form-group">
                <label>CPF RP *</label>
                <input type="text" name="cpf" required>
            </div>
            <div class="form-group">
                <label>RG RP</label>
                <input type="text" name="rg">
            </div>
            <div class="form-group">
                <label>Data de Nascimento *</label>
                <input type="date" name="birthDate" required>
            </div>
            <button type="submit" class="btn btn-primary">Cadastrar</button>
        </form>
    `;
    showModal();
}

function saveCitizen(event) {
    event.preventDefault();
    
    const formData = new FormData(event.target);
    const citizen = {
        id: generateId(),
        ...Object.fromEntries(formData),
        createdAt: new Date().toISOString(),
        createdBy: currentUser.name
    };
    
    const citizens = getCitizens();
    citizens.push(citizen);
    saveCitizens(citizens);
    
    addLog('criacao', `${currentUser.name} cadastrou cidadão ${citizen.name}`);
    showToast('Cidadão cadastrado com sucesso', 'success');
    
    closeModal();
    loadCitizensList();
    updateDashboardStats();
}

// ========================================
// VEÍCULOS
// ========================================

function loadVehiclesList() {
    const vehicles = getVehicles();
    const container = document.getElementById('vehiclesList');
    
    if (vehicles.length === 0) {
        container.innerHTML = '<p style="color: var(--text-secondary); text-align: center; padding: 2rem;">Nenhum veículo registrado.</p>';
        return;
    }
    
    container.innerHTML = vehicles.map(vehicle => `
        <div class="data-item">
            <h4>${vehicle.model} - ${vehicle.plate}</h4>
            <p>Proprietário: ${vehicle.owner}</p>
            <p>Cor: ${vehicle.color} | Ano: ${vehicle.year}</p>
            <small>Registrado em: ${formatDate(vehicle.createdAt)}</small>
        </div>
    `).join('');
}

function showNewVehicleForm() {
    const modalBody = document.getElementById('modalBody');
    modalBody.innerHTML = `
        <h2>Novo Veículo</h2>
        <form onsubmit="saveVehicle(event)">
            <div class="form-group">
                <label>Placa *</label>
                <input type="text" name="plate" required>
            </div>
            <div class="form-group">
                <label>Modelo *</label>
                <input type="text" name="model" required>
            </div>
            <div class="form-group">
                <label>Cor *</label>
                <input type="text" name="color" required>
            </div>
            <div class="form-group">
                <label>Ano *</label>
                <input type="number" name="year" required>
            </div>
            <div class="form-group">
                <label>Proprietário *</label>
                <input type="text" name="owner" required>
            </div>
            <button type="submit" class="btn btn-primary">Cadastrar</button>
        </form>
    `;
    showModal();
}

function saveVehicle(event) {
    event.preventDefault();
    
    const formData = new FormData(event.target);
    const vehicle = {
        id: generateId(),
        ...Object.fromEntries(formData),
        createdAt: new Date().toISOString(),
        createdBy: currentUser.name
    };
    
    const vehicles = getVehicles();
    vehicles.push(vehicle);
    saveVehicles(vehicles);
    
    addLog('criacao', `${currentUser.name} cadastrou veículo ${vehicle.plate}`);
    showToast('Veículo cadastrado com sucesso', 'success');
    
    closeModal();
    loadVehiclesList();
    updateDashboardStats();
}

// ========================================
// BUSCA
// ========================================

function performSearch() {
    const query = document.getElementById('searchInput').value.toLowerCase();
    const type = document.getElementById('searchType').value;
    const resultsContainer = document.getElementById('searchResults');
    
    if (!query) {
        resultsContainer.innerHTML = '<p style="color: var(--text-secondary);">Digite algo para buscar.</p>';
        return;
    }
    
    let results = [];
    
    if (type === 'all' || type === 'documents') {
        const docs = getDocuments().filter(doc => 
            JSON.stringify(doc).toLowerCase().includes(query)
        );
        results.push(...docs.map(doc => ({ type: 'document', data: doc })));
    }
    
    if (type === 'all' || type === 'citizens') {
        const citizens = getCitizens().filter(c => 
            JSON.stringify(c).toLowerCase().includes(query)
        );
        results.push(...citizens.map(c => ({ type: 'citizen', data: c })));
    }
    
    if (type === 'all' || type === 'vehicles') {
        const vehicles = getVehicles().filter(v => 
            JSON.stringify(v).toLowerCase().includes(query)
        );
        results.push(...vehicles.map(v => ({ type: 'vehicle', data: v })));
    }
    
    if (results.length === 0) {
        resultsContainer.innerHTML = '<p style="color: var(--text-secondary);">Nenhum resultado encontrado.</p>';
        return;
    }
    
    resultsContainer.innerHTML = results.map(result => {
        if (result.type === 'document') {
            return `
                <div class="data-item" onclick="viewDocument('${result.data.id}')">
                    <h4>${getDocumentTitle(result.data.type)} #${result.data.protocol}</h4>
                    <p>${result.data.citizenName || 'Sem nome'}</p>
                    <small>${formatDate(result.data.createdAt)}</small>
                </div>
            `;
        } else if (result.type === 'citizen') {
            return `
                <div class="data-item">
                    <h4>👤 ${result.data.name}</h4>
                    <p>CPF: ${result.data.cpf}</p>
                </div>
            `;
        } else if (result.type === 'vehicle') {
            return `
                <div class="data-item">
                    <h4>🚗 ${result.data.model} - ${result.data.plate}</h4>
                    <p>Proprietário: ${result.data.owner}</p>
                </div>
            `;
        }
    }).join('');
    
    addLog('busca', `${currentUser.name} realizou busca por "${query}"`);
}

// ========================================
// LOGS
// ========================================

function loadLogs() {
    if (currentUser.role !== 'dono' && currentUser.role !== 'adm') {
        document.getElementById('logsList').innerHTML = '<p style="color: var(--danger-color);">Acesso negado.</p>';
        return;
    }
    
    const logs = getLogs().reverse();
    const container = document.getElementById('logsList');
    
    if (logs.length === 0) {
        container.innerHTML = '<p style="color: var(--text-secondary);">Nenhum log registrado.</p>';
        return;
    }
    
    container.innerHTML = logs.map(log => `
        <div class="log-item">
            [${formatDate(log.timestamp)}] ${log.type.toUpperCase()}: ${log.message}
        </div>
    `).join('');
}

function addLog(type, message) {
    const logs = getLogs();
    logs.push({
        id: generateId(),
        type: type,
        message: message,
        timestamp: new Date().toISOString(),
        user: currentUser?.name || 'Sistema'
    });
    saveLogs(logs);
}

// ========================================
// INTEGRAÇÃO DISCORD
// ========================================

async function sendDiscordNotification(eventType, data) {
    if (!DISCORD_CONFIG.enabled) return;
    if (!DISCORD_CONFIG.enabledEvents[eventType]) return;
    
    try {
        const embed = createDiscordEmbed(eventType, data);
        
        const payload = {
            username: DISCORD_CONFIG.botName,
            avatar_url: DISCORD_CONFIG.botAvatar,
            embeds: [embed]
        };
        
        await fetch(DISCORD_CONFIG.webhookUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload)
        });
        
        console.log('✅ Notificação enviada ao Discord:', eventType);
    } catch (error) {
        console.error('❌ Erro ao enviar notificação ao Discord:', error);
    }
}

function createDiscordEmbed(eventType, data) {
    const timestamp = new Date().toISOString();
    
    const embeds = {
        login: {
            title: '🔓 Login no Sistema',
            description: `**${data.user}** (${data.role}) acabou de fazer login`,
            color: 3066993, // Verde
            fields: [
                { name: '👤 Usuário', value: data.user, inline: true },
                { name: '🎭 Cargo', value: data.role.toUpperCase(), inline: true },
                { name: '🕐 Horário', value: formatDate(timestamp), inline: false }
            ]
        },
        logout: {
            title: '🔒 Logout do Sistema',
            description: `**${data.user}** (${data.role}) saiu do sistema`,
            color: 15158332, // Vermelho
            fields: [
                { name: '👤 Usuário', value: data.user, inline: true },
                { name: '🎭 Cargo', value: data.role.toUpperCase(), inline: true }
            ]
        },
        documentCreate: {
            title: '📄 Novo Documento Criado',
            description: `**${data.documentType}** foi criado`,
            color: 3447003, // Azul
            fields: [
                { name: '📋 Tipo', value: data.documentType, inline: true },
                { name: '🔢 Protocolo', value: data.protocol, inline: true },
                { name: '👤 Criado por', value: `${data.createdBy} (${data.role})`, inline: false },
                { name: '📝 Assunto', value: data.subject || 'N/A', inline: false }
            ]
        },
        documentEdit: {
            title: '✏️ Documento Editado',
            description: `**${data.documentType}** foi modificado`,
            color: 15844367, // Amarelo/Laranja
            fields: [
                { name: '📋 Tipo', value: data.documentType, inline: true },
                { name: '🔢 Protocolo', value: data.protocol, inline: true },
                { name: '👤 Editado por', value: `${data.editedBy} (${data.role})`, inline: false },
                { name: '⚠️ Alteração', value: 'Apenas o DONO pode editar documentos', inline: false }
            ]
        },
        documentDelete: {
            title: '🗑️ Documento Apagado',
            description: `**${data.documentType}** foi removido do sistema`,
            color: 10038562, // Roxo/Vermelho escuro
            fields: [
                { name: '📋 Tipo', value: data.documentType, inline: true },
                { name: '🔢 Protocolo', value: data.protocol, inline: true },
                { name: '👤 Apagado por', value: `${data.deletedBy} (${data.role})`, inline: false },
                { name: '⚠️ Ação Crítica', value: 'DOCUMENTO REMOVIDO PERMANENTEMENTE', inline: false }
            ]
        },
        criticalActions: {
            title: '🚨 Ação Crítica no Sistema',
            description: data.message,
            color: 16711680, // Vermelho forte
            fields: [
                { name: '⚠️ Tipo de Ação', value: data.actionType, inline: true },
                { name: '👤 Usuário', value: `${data.user} (${data.role})`, inline: true },
                { name: '📝 Detalhes', value: data.details || 'Sem detalhes adicionais', inline: false }
            ]
        }
    };
    
    const embed = embeds[eventType] || {
        title: '📌 Evento do Sistema',
        description: data.message || 'Evento registrado',
        color: 9807270,
        fields: []
    };
    
    embed.timestamp = timestamp;
    embed.footer = {
        text: 'Sistema RP Rio de Janeiro',
        icon_url: 'https://i.imgur.com/4M34hi2.png'
    };
    
    return embed;
}

function clearLogs() {
    if (currentUser.role !== 'dono') {
        showToast('Apenas o Dono pode limpar logs', 'error');
        return;
    }
    
    if (!confirm('Tem certeza que deseja limpar todos os logs?')) return;
    
    saveLogs([]);
    loadLogs();
    showToast('Logs limpos com sucesso', 'success');
}

// ========================================
// UTILIDADES
// ========================================

function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

function generateProtocol() {
    const prefix = 'RPRJ';
    const year = new Date().getFullYear();
    const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    return `${prefix}-${year}-${random}`;
}

function getDocumentTitle(type) {
    const titles = {
        'rg': 'RG RP',
        'cpf': 'CPF RP',
        'cnh': 'CNH RP',
        'mandado-prisao': 'Mandado de Prisão',
        'mandado-busca': 'Mandado de Busca',
        'bo': 'Boletim de Ocorrência',
        'prisao-flagrante': 'Auto de Prisão',
        'multa': 'Multa de Trânsito',
        'ficha-criminal': 'Ficha Criminal',
        'obito': 'Registro de Óbito'
    };
    return titles[type] || type;
}

function formatFieldName(field) {
    const names = {
        'fullName': 'Nome Completo',
        'birthDate': 'Data de Nascimento',
        'parents': 'Filiação',
        'birthPlace': 'Naturalidade',
        'cpf': 'CPF RP',
        'cpfNumber': 'Número CPF',
        'category': 'Categoria',
        'issueDate': 'Data de Emissão',
        'expiryDate': 'Validade',
        'accusedName': 'Nome do Acusado',
        'crime': 'Crime',
        'prisonType': 'Tipo de Prisão',
        'judge': 'Juiz',
        'address': 'Endereço',
        'reason': 'Motivo',
        'objects': 'Objetos Procurados',
        'type': 'Tipo',
        'location': 'Local',
        'occurrenceDate': 'Data e Hora',
        'report': 'Relato',
        'victim': 'Vítima',
        'suspect': 'Suspeito',
        'prisonerName': 'Nome do Preso',
        'officer': 'Oficial',
        'witnesses': 'Testemunhas',
        'infraction': 'Infração',
        'driver': 'Condutor',
        'plate': 'Placa',
        'amount': 'Valor',
        'agent': 'Agente',
        'records': 'Antecedentes',
        'status': 'Status',
        'deceasedName': 'Nome do Falecido',
        'deathDate': 'Data do Óbito',
        'cause': 'Causa',
        'doctor': 'Médico'
    };
    return names[field] || field;
}

function formatDate(dateString) {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleString('pt-BR');
}

function updateClock() {
    const now = new Date();
    const timeString = now.toLocaleTimeString('pt-BR');
    const dateString = now.toLocaleDateString('pt-BR');
    const clockElement = document.getElementById('currentTime');
    if (clockElement) {
        clockElement.textContent = `${dateString} ${timeString}`;
    }
}

function toggleTheme() {
    const html = document.documentElement;
    const currentTheme = html.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    
    html.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
    
    const icon = document.getElementById('themeToggle');
    icon.textContent = newTheme === 'dark' ? '☀️' : '🌙';
}

function showModal() {
    document.getElementById('modal').classList.add('active');
}

function closeModal() {
    document.getElementById('modal').classList.remove('active');
}

function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = `toast ${type} show`;
    
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

function handleKeyboardShortcuts(e) {
    if (!currentUser) return;
    
    if (e.ctrlKey && e.key === 'k') {
        e.preventDefault();
        document.getElementById('searchInput')?.focus();
    }
    
    if (e.ctrlKey && e.key === 'd') {
        e.preventDefault();
        document.querySelector('[data-page="dashboard"]')?.click();
    }
    
    if (e.ctrlKey && e.key === 'n') {
        e.preventDefault();
        document.querySelector('[data-page="documents"]')?.click();
    }
}

// Permissões
function canEdit() {
    return currentUser && currentUser.role === 'dono';
}

function canDelete() {
    return currentUser && currentUser.role === 'dono';
}

// Banco de dados (localStorage)
function getDocuments() {
    return JSON.parse(localStorage.getItem('documents') || '[]');
}

function saveDocuments(docs) {
    localStorage.setItem('documents', JSON.stringify(docs));
}

function getCitizens() {
    return JSON.parse(localStorage.getItem('citizens') || '[]');
}

function saveCitizens(citizens) {
    localStorage.setItem('citizens', JSON.stringify(citizens));
}

function getVehicles() {
    return JSON.parse(localStorage.getItem('vehicles') || '[]');
}

function saveVehicles(vehicles) {
    localStorage.setItem('vehicles', JSON.stringify(vehicles));
}

function getLogs() {
    return JSON.parse(localStorage.getItem('logs') || '[]');
}

function saveLogs(logs) {
    localStorage.setItem('logs', JSON.stringify(logs));
}

// Carregar tema salvo
const savedTheme = localStorage.getItem('theme');
if (savedTheme) {
    document.documentElement.setAttribute('data-theme', savedTheme);
    const icon = document.getElementById('themeToggle');
    if (icon) icon.textContent = savedTheme === 'dark' ? '☀️' : '🌙';
}

// ========================================
// EXPORTAÇÃO DE DOCUMENTOS
// ========================================

function exportDocument(id) {
    const doc = getDocuments().find(d => d.id === id);
    if (!doc) {
        showToast('Documento não encontrado', 'error');
        return;
    }
    
    const modalBody = document.getElementById('modalBody');
    modalBody.innerHTML = `
        <h2>📥 Exportar Documento</h2>
        <div style="background: var(--bg-secondary); padding: 1rem; border-radius: 8px; margin: 1rem 0;">
            <p><strong>Documento:</strong> ${getDocumentTitle(doc.type)}</p>
            <p><strong>Protocolo:</strong> ${doc.protocol}</p>
        </div>
        <div style="display: grid; gap: 1rem; margin-top: 1.5rem;">
            <button onclick="exportAsText('${doc.id}')" class="btn btn-primary">
                📄 Exportar como TXT
            </button>
            <button onclick="copyToClipboard('${doc.id}')" class="btn btn-primary">
                📋 Copiar para Área de Transferência
            </button>
            <button onclick="printDocument('${doc.id}')" class="btn btn-primary">
                🖨️ Imprimir
            </button>
        </div>
    `;
    showModal();
    
    addLog('exportacao', `${currentUser.name} iniciou exportação de ${getDocumentTitle(doc.type)} #${doc.protocol}`);
}

function exportAsText(id) {
    const doc = getDocuments().find(d => d.id === id);
    if (!doc) return;
    
    const content = generateDocumentText(doc);
    
    // Criar blob e download
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.type}_${doc.protocol}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    showToast('Documento exportado com sucesso!', 'success');
    addLog('exportacao', `${currentUser.name} exportou ${getDocumentTitle(doc.type)} #${doc.protocol} como TXT`);
    
    // Notificar Discord
    sendDiscordNotification('criticalActions', {
        message: 'Documento exportado',
        actionType: 'Exportação TXT',
        user: currentUser.name,
        role: currentUser.role,
        details: `${getDocumentTitle(doc.type)} #${doc.protocol}`
    });
}

function copyToClipboard(id) {
    const doc = getDocuments().find(d => d.id === id);
    if (!doc) return;
    
    const content = generateDocumentText(doc);
    
    navigator.clipboard.writeText(content).then(() => {
        showToast('Documento copiado para área de transferência!', 'success');
        closeModal();
        addLog('exportacao', `${currentUser.name} copiou ${getDocumentTitle(doc.type)} #${doc.protocol}`);
    }).catch(err => {
        showToast('Erro ao copiar documento', 'error');
        console.error('Erro ao copiar:', err);
    });
}

function printDocument(id) {
    const doc = getDocuments().find(d => d.id === id);
    if (!doc) return;
    
    const content = generateDocumentHTML(doc);
    
    const printWindow = window.open('', '_blank');
    printWindow.document.write(content);
    printWindow.document.close();
    printWindow.focus();
    
    setTimeout(() => {
        printWindow.print();
        printWindow.close();
    }, 250);
    
    showToast('Preparando documento para impressão...', 'success');
    addLog('exportacao', `${currentUser.name} imprimiu ${getDocumentTitle(doc.type)} #${doc.protocol}`);
}

function generateDocumentText(doc) {
    const separator = '='.repeat(60);
    const line = '-'.repeat(60);
    
    let text = `${separator}\n`;
    text += `SISTEMA RP RIO DE JANEIRO\n`;
    text += `${getDocumentTitle(doc.type).toUpperCase()}\n`;
    text += `${separator}\n\n`;
    
    text += `PROTOCOLO: ${doc.protocol}\n`;
    text += `STATUS: ${doc.status.toUpperCase()}\n`;
    text += `CRIADO POR: ${doc.createdBy} (${doc.createdByRole.toUpperCase()})\n`;
    text += `DATA DE CRIAÇÃO: ${formatDate(doc.createdAt)}\n`;
    
    if (doc.editedBy) {
        text += `ÚLTIMA EDIÇÃO: ${doc.editedBy} em ${formatDate(doc.editedAt)}\n`;
    }
    
    text += `\n${line}\n`;
    text += `INFORMAÇÕES DO DOCUMENTO\n`;
    text += `${line}\n\n`;
    
    Object.entries(doc).forEach(([key, value]) => {
        if (!['id', 'protocol', 'type', 'status', 'createdBy', 'createdByRole', 'createdAt', 'editedBy', 'editedAt', 'editHistory', 'citizenName'].includes(key)) {
            text += `${formatFieldName(key).toUpperCase()}: ${value}\n`;
        }
    });
    
    if (doc.editHistory && doc.editHistory.length > 0) {
        text += `\n${line}\n`;
        text += `HISTÓRICO DE EDIÇÕES\n`;
        text += `${line}\n\n`;
        
        doc.editHistory.forEach((edit, index) => {
            text += `Edição ${index + 1}:\n`;
            text += `  Editado por: ${edit.editedBy}\n`;
            text += `  Data: ${formatDate(edit.editedAt)}\n`;
            text += `  Campos alterados: ${edit.changes.join(', ')}\n\n`;
        });
    }
    
    text += `\n${separator}\n`;
    text += `Documento gerado pelo Sistema RP RJ\n`;
    text += `Data de exportação: ${formatDate(new Date().toISOString())}\n`;
    text += `${separator}\n`;
    
    return text;
}

function generateDocumentHTML(doc) {
    return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <title>${getDocumentTitle(doc.type)} - ${doc.protocol}</title>
            <style>
                body {
                    font-family: 'Courier New', monospace;
                    max-width: 800px;
                    margin: 0 auto;
                    padding: 20px;
                    line-height: 1.6;
                }
                .header {
                    text-align: center;
                    border-bottom: 3px double #000;
                    padding-bottom: 20px;
                    margin-bottom: 30px;
                }
                .header h1 {
                    margin: 0;
                    font-size: 24px;
                }
                .header h2 {
                    margin: 10px 0 0 0;
                    font-size: 18px;
                }
                .section {
                    margin: 20px 0;
                    border: 1px solid #000;
                    padding: 15px;
                }
                .section-title {
                    font-weight: bold;
                    font-size: 16px;
                    margin-bottom: 10px;
                    text-decoration: underline;
                }
                .field {
                    margin: 8px 0;
                }
                .field-label {
                    font-weight: bold;
                }
                .footer {
                    margin-top: 40px;
                    text-align: center;
                    border-top: 1px solid #000;
                    padding-top: 20px;
                    font-size: 12px;
                }
                @media print {
                    body {
                        padding: 0;
                    }
                }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>🏙️ SISTEMA RP RIO DE JANEIRO</h1>
                <h2>${getDocumentTitle(doc.type).toUpperCase()}</h2>
            </div>
            
            <div class="section">
                <div class="section-title">IDENTIFICAÇÃO DO DOCUMENTO</div>
                <div class="field"><span class="field-label">Protocolo:</span> ${doc.protocol}</div>
                <div class="field"><span class="field-label">Status:</span> ${doc.status.toUpperCase()}</div>
                <div class="field"><span class="field-label">Criado por:</span> ${doc.createdBy} (${doc.createdByRole.toUpperCase()})</div>
                <div class="field"><span class="field-label">Data de criação:</span> ${formatDate(doc.createdAt)}</div>
                ${doc.editedBy ? `<div class="field"><span class="field-label">Última edição:</span> ${doc.editedBy} em ${formatDate(doc.editedAt)}</div>` : ''}
            </div>
            
            <div class="section">
                <div class="section-title">INFORMAÇÕES DO DOCUMENTO</div>
                ${Object.entries(doc).filter(([key]) => 
                    !['id', 'protocol', 'type', 'status', 'createdBy', 'createdByRole', 'createdAt', 'editedBy', 'editedAt', 'editHistory', 'citizenName'].includes(key)
                ).map(([key, value]) => `
                    <div class="field"><span class="field-label">${formatFieldName(key)}:</span> ${value}</div>
                `).join('')}
            </div>
            
            ${doc.editHistory && doc.editHistory.length > 0 ? `
                <div class="section">
                    <div class="section-title">HISTÓRICO DE EDIÇÕES</div>
                    ${doc.editHistory.map((edit, index) => `
                        <div class="field">
                            <strong>Edição ${index + 1}:</strong><br>
                            Editado por: ${edit.editedBy}<br>
                            Data: ${formatDate(edit.editedAt)}<br>
                            Campos alterados: ${edit.changes.join(', ')}
                        </div>
                    `).join('')}
                </div>
            ` : ''}
            
            <div class="footer">
                <p>Documento gerado pelo Sistema RP Rio de Janeiro</p>
                <p>Data de exportação: ${formatDate(new Date().toISOString())}</p>
                <p>Este documento é válido apenas para fins de Roleplay</p>
            </div>
        </body>
        </html>
    `;
}
