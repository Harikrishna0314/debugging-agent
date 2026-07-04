/* ==========================================================================
   AURADEBUG AI APPLICATION CONTROLLER
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
    // -------------------------------------------------------------
    // State management
    // -------------------------------------------------------------
    const state = {
        currentFile: 'server.js',
        currentAgent: 'sentry',
        fileStates: {},             // Holds current user edits per file
        remediationStatus: {},       // { 'server.js': { scanned: false, fixed: false } }
        activeLogsRunner: null,
        chatHistory: {},            // { 'sentry': [messages], 'valkyrie': [messages], ... }
        canvasAnimationId: null
    };

    // -------------------------------------------------------------
    // DOM Selectors
    // -------------------------------------------------------------
    const themeSelect = document.getElementById('theme-select');
    const workspaceFiles = document.getElementById('workspace-files');
    const playButtons = document.querySelectorAll('.play-btn');
    
    const tabCode = document.getElementById('tab-btn-code');
    const tabTrace = document.getElementById('tab-btn-trace');
    const tabDiff = document.getElementById('tab-btn-diff');
    const tabDiag = document.getElementById('tab-btn-diag');
    const tabLinks = document.querySelectorAll('.tab-link');
    const tabContents = document.querySelectorAll('.tab-content');
    
    const codeTextarea = document.getElementById('code-textarea');
    const lineNumbers = document.getElementById('line-numbers');
    const currentFileIcon = document.getElementById('current-file-icon');
    const currentFileName = document.getElementById('current-file-name');
    const currentFileLang = document.getElementById('current-file-lang');
    const btnResetCode = document.getElementById('btn-reset-code');
    const btnScanCode = document.getElementById('btn-scan-code');
    const btnApplyPatch = document.getElementById('btn-apply-patch');
    const btnDiffApplyPatch = document.getElementById('btn-diff-apply-patch');
    const bugBanner = document.getElementById('bug-banner');
    const bugDescription = document.getElementById('bug-description');
    
    const traceCanvas = document.getElementById('trace-canvas');
    const traceDetails = document.getElementById('trace-details');
    const diffOriginalCode = document.getElementById('diff-original-code');
    const diffPatchedCode = document.getElementById('diff-patched-code');
    
    const healthValue = document.getElementById('health-value');
    const healthProgress = document.getElementById('health-progress');
    const healthStatusSub = document.getElementById('health-status-sub');
    const vulnHigh = document.getElementById('vuln-high');
    const vulnMed = document.getElementById('vuln-med');
    const vulnComplexity = document.getElementById('vuln-complexity');
    const vulnWarningAlert = document.getElementById('vuln-warning-alert');
    const perfRamVal = document.getElementById('perf-ram-val');
    const perfRamFill = document.getElementById('perf-ram-fill');
    const perfCpuVal = document.getElementById('perf-cpu-val');
    const perfCpuFill = document.getElementById('perf-cpu-fill');
    
    const agentAvatar = document.getElementById('agent-avatar');
    const agentName = document.getElementById('agent-name');
    const agentTitle = document.getElementById('agent-title');
    const agentPane = document.querySelector('.agent-pane');
    const personaButtons = document.querySelectorAll('.persona-btn');
    const modeTabs = document.querySelectorAll('.mode-tab');
    const terminalBody = document.getElementById('terminal-body');
    const chatConversation = document.getElementById('chat-conversation');
    const chatInputForm = document.getElementById('chat-input-form');
    const chatInputField = document.getElementById('chat-input-field');
    const agentActivityStatus = document.getElementById('agent-activity-status');

    // -------------------------------------------------------------
    // Core Initialization
    // -------------------------------------------------------------
    function init() {
        // Initialize file state values
        Object.keys(mockData.files).forEach(filename => {
            state.fileStates[filename] = mockData.files[filename].code;
            state.remediationStatus[filename] = { scanned: false, fixed: false };
        });

        // Initialize chat histories per agent
        Object.keys(mockData.agents).forEach(agentId => {
            const agent = mockData.agents[agentId];
            state.chatHistory[agentId] = [
                {
                    sender: agent.name,
                    text: `Hello, developer. I am ${agent.name}, ${agent.title}. ${agent.tagline}`,
                    isAgent: true
                }
            ];
        });

        // Render Workspace File List
        renderWorkspaceFiles();

        // Load Default File
        loadFile(state.currentFile);

        // Load Default Agent
        loadAgent(state.currentAgent);

        // Set line numbers update listener
        codeTextarea.addEventListener('input', updateLineNumbers);
        codeTextarea.addEventListener('scroll', () => {
            lineNumbers.scrollTop = codeTextarea.scrollTop;
        });

        // Setup theme listener
        themeSelect.addEventListener('change', (e) => {
            setTheme(e.target.value);
        });

        // Setup Event Listeners for actions
        btnResetCode.addEventListener('click', resetCurrentFileCode);
        btnScanCode.addEventListener('click', triggerAgentScan);
        btnApplyPatch.addEventListener('click', applyPatch);
        btnDiffApplyPatch.addEventListener('click', applyPatch);

        // Setup Playground injector shortcuts
        playButtons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const targetFile = e.currentTarget.getAttribute('data-file');
                // Auto switch tabs to code editor
                switchTab('tab-code');
                loadFile(targetFile);
            });
        });

        // Setup chat form
        chatInputForm.addEventListener('submit', handleChatSubmit);

        // Tab setup
        tabLinks.forEach(link => {
            link.addEventListener('click', (e) => {
                const tabId = e.currentTarget.getAttribute('data-tab');
                switchTab(tabId);
            });
        });

        // Mode switch tabs (Console vs Chat)
        modeTabs.forEach(tab => {
            tab.addEventListener('click', (e) => {
                const targetMode = e.currentTarget.getAttribute('data-mode');
                modeTabs.forEach(t => t.classList.remove('active'));
                e.currentTarget.classList.add('active');
                
                document.querySelectorAll('.agent-body-container .mode-content').forEach(content => {
                    content.classList.remove('active');
                });
                document.getElementById(`agent-mode-${targetMode}`).classList.add('active');
            });
        });

        // Persona selectors
        personaButtons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const agentId = e.currentTarget.getAttribute('data-agent');
                loadAgent(agentId);
            });
        });

        // Setup canvas resizing
        window.addEventListener('resize', () => {
            if (document.getElementById('tab-trace').classList.contains('active')) {
                drawTraceCanvas();
            }
        });

        // Init progress ring
        const radius = healthProgress.r.baseVal.value;
        const circumference = radius * 2 * Math.PI;
        healthProgress.style.strokeDasharray = `${circumference} ${circumference}`;
        healthProgress.style.strokeDashoffset = circumference;
    }

    // -------------------------------------------------------------
    // Theme Management
    // -------------------------------------------------------------
    function setTheme(themeName) {
        document.documentElement.setAttribute('data-theme', themeName);
        // Redraw canvas if active
        if (document.getElementById('tab-trace').classList.contains('active')) {
            drawTraceCanvas();
        }
    }

    // -------------------------------------------------------------
    // File Management
    // -------------------------------------------------------------
    function renderWorkspaceFiles() {
        workspaceFiles.innerHTML = '';
        Object.keys(mockData.files).forEach(filename => {
            const file = mockData.files[filename];
            const isFixed = state.remediationStatus[filename].fixed;
            const li = document.createElement('li');
            li.className = `file-item ${filename === state.currentFile ? 'active' : ''} ${isFixed ? 'resolved' : ''}`;
            li.id = `file-item-${filename.replace('.', '-')}`;
            li.innerHTML = `
                <div class="file-info-node">
                    <span class="file-icon">${file.icon}</span>
                    <span>${file.name}</span>
                </div>
                <span class="bug-indicator"></span>
            `;
            li.addEventListener('click', () => loadFile(filename));
            workspaceFiles.appendChild(li);
        });
    }

    function loadFile(filename) {
        // Save current code
        if (state.currentFile) {
            state.fileStates[state.currentFile] = codeTextarea.value;
        }

        state.currentFile = filename;
        const fileInfo = mockData.files[filename];

        // Update UI
        currentFileIcon.textContent = fileInfo.icon;
        currentFileName.textContent = fileInfo.name;
        currentFileLang.textContent = fileInfo.language;
        
        // Highlight in Workspace Tree
        document.querySelectorAll('.file-list .file-item').forEach(item => {
            item.classList.remove('active');
        });
        const currentItem = document.getElementById(`file-item-${filename.replace('.', '-')}`);
        if (currentItem) currentItem.classList.add('active');

        // Load Code into Editor
        codeTextarea.value = state.fileStates[filename];
        updateLineNumbers();

        // Update alert banners / actions
        updateFileStatusUI();

        // Clear terminal & console
        stopActiveLogsRunner();
        clearTerminal();
        addLogLine("system", `Active file context changed to ${filename}.`);
        addLogLine("system", `System scanned structural outline. AI Agent is standby.`);

        // Force redraw on tabs
        if (document.getElementById('tab-trace').classList.contains('active')) {
            drawTraceCanvas();
        }
        if (document.getElementById('tab-diff').classList.contains('active')) {
            renderDiffView();
        }
        if (document.getElementById('tab-diagnostics').classList.contains('active')) {
            renderDiagnostics();
        }
    }

    function updateFileStatusUI() {
        const fileInfo = mockData.files[state.currentFile];
        const status = state.remediationStatus[state.currentFile];

        if (status.fixed) {
            bugBanner.className = "bug-banner resolved";
            bugBanner.querySelector('.bug-banner-icon').textContent = "✅";
            bugBanner.querySelector('.bug-banner-text').textContent = "Remediation verified! All tests passed.";
            btnScanCode.disabled = true;
            btnApplyPatch.disabled = true;
            btnDiffApplyPatch.disabled = true;
        } else {
            bugBanner.className = "bug-banner";
            bugBanner.querySelector('.bug-banner-icon').textContent = "⚠️";
            bugBanner.querySelector('.bug-banner-text').textContent = `Vulnerability Alert: ${fileInfo.bugType}`;
            btnScanCode.disabled = false;
            
            if (status.scanned) {
                btnApplyPatch.disabled = false;
                btnDiffApplyPatch.disabled = false;
            } else {
                btnApplyPatch.disabled = true;
                btnDiffApplyPatch.disabled = true;
            }
        }
    }

    function resetCurrentFileCode() {
        stopActiveLogsRunner();
        const fileInfo = mockData.files[state.currentFile];
        state.fileStates[state.currentFile] = fileInfo.code;
        state.remediationStatus[state.currentFile].scanned = false;
        state.remediationStatus[state.currentFile].fixed = false;

        codeTextarea.value = fileInfo.code;
        updateLineNumbers();
        updateFileStatusUI();
        renderWorkspaceFiles();
        
        clearTerminal();
        addLogLine("system", `Restored original buggy template for ${state.currentFile}.`);
        
        // Refresh canvas / diagnostics
        if (document.getElementById('tab-trace').classList.contains('active')) {
            drawTraceCanvas();
        }
        renderDiagnostics();
        renderDiffView();
    }

    function updateLineNumbers() {
        const text = codeTextarea.value;
        const lines = text.split('\n');
        lineNumbers.innerHTML = '';
        for (let i = 1; i <= lines.length; i++) {
            const line = document.createElement('div');
            line.className = 'line-num';
            line.textContent = i;
            lineNumbers.appendChild(line);
        }
        lineNumbers.scrollTop = codeTextarea.scrollTop;
    }

    // -------------------------------------------------------------
    // Agent Persona Switcher
    // -------------------------------------------------------------
    function loadAgent(agentId) {
        state.currentAgent = agentId;
        const agent = mockData.agents[agentId];

        // Update buttons
        personaButtons.forEach(btn => {
            btn.classList.remove('active');
            if (btn.getAttribute('data-agent') === agentId) {
                btn.classList.add('active');
            }
        });

        // Set variables for visual theme classes
        agentAvatar.textContent = agent.avatar;
        agentName.textContent = agent.name;
        agentTitle.textContent = agent.title;

        // Apply theme color classes to pane elements
        agentPane.style.setProperty('--accent-cyan', agent.accentColor);
        document.querySelector('.agent-avatar-ring').style.boxShadow = `0 0 12px ${agent.accentColor}4D`;

        // Render Chat history for this agent
        renderChatHistory();
    }

    // -------------------------------------------------------------
    // Tabs Navigation
    // -------------------------------------------------------------
    function switchTab(tabId) {
        tabLinks.forEach(btn => {
            btn.classList.remove('active');
            if (btn.getAttribute('data-tab') === tabId) {
                btn.classList.add('active');
            }
        });

        tabContents.forEach(content => {
            content.classList.remove('active');
        });
        document.getElementById(tabId).classList.add('active');

        // Action routines on selection
        if (tabId === 'tab-trace') {
            drawTraceCanvas();
        } else if (tabId === 'tab-diff') {
            renderDiffView();
        } else if (tabId === 'tab-diagnostics') {
            renderDiagnostics();
        }
    }

    // -------------------------------------------------------------
    // Agent Scan & Terminal Simulation
    // -------------------------------------------------------------
    function triggerAgentScan() {
        const fileInfo = mockData.files[state.currentFile];
        const status = state.remediationStatus[state.currentFile];

        if (status.fixed) return;

        // Reset variables
        stopActiveLogsRunner();
        clearTerminal();
        agentActivityStatus.textContent = "AGENT SCANNING...";
        agentActivityStatus.parentElement.querySelector('.status-dot').className = "status-dot yellow";
        agentPane.classList.add('thinking');
        
        let logIndex = 0;
        const scanLogs = fileInfo.logs;

        function runLoggingSequence() {
            if (logIndex < scanLogs.length) {
                const log = scanLogs[logIndex];
                let logType = "info";
                
                if (log.includes("[ALERT]") || log.includes("[CRITICAL]")) {
                    logType = "danger";
                } else if (log.includes("[WARNING]")) {
                    logType = "warning";
                } else if (log.includes("verified") || log.includes("resolved")) {
                    logType = "success";
                }

                addLogLine(logType, log);
                logIndex++;
                
                // Slightly randomized typing delay to feel realistic
                const delay = 400 + Math.random() * 600;
                state.activeLogsRunner = setTimeout(runLoggingSequence, delay);
            } else {
                // Completed Scan
                state.remediationStatus[state.currentFile].scanned = true;
                agentPane.classList.remove('thinking');
                agentActivityStatus.textContent = "SCAN COMPLETED";
                agentActivityStatus.parentElement.querySelector('.status-dot').className = "status-dot green";

                updateFileStatusUI();
                
                // Write message to chat
                appendAgentMessage(`I've completed my assessment of \`${state.currentFile}\`. I identified key vulnerabilities and calculated a safe code patch. Go to the **Split Diff View** or click **'Apply Agent Patch'** below the editor to apply it.`);
                
                // If tabs are active, update them
                if (document.getElementById('tab-trace').classList.contains('active')) {
                    drawTraceCanvas();
                }
                renderDiagnostics();
                renderDiffView();
            }
        }

        runLoggingSequence();
    }

    function stopActiveLogsRunner() {
        if (state.activeLogsRunner) {
            clearTimeout(state.activeLogsRunner);
            state.activeLogsRunner = null;
        }
        agentPane.classList.remove('thinking');
        agentActivityStatus.textContent = "AGENT IDLE";
        agentActivityStatus.parentElement.querySelector('.status-dot').className = "status-dot green";
    }

    function clearTerminal() {
        terminalBody.innerHTML = '';
    }

    function addLogLine(type, text) {
        const line = document.createElement('div');
        line.className = `log-line ${type}`;
        line.textContent = `[${new Date().toLocaleTimeString()}] ${text}`;
        terminalBody.appendChild(line);
        terminalBody.scrollTop = terminalBody.scrollHeight;
    }

    // -------------------------------------------------------------
    // Diff Calculations
    // -------------------------------------------------------------
    function renderDiffView() {
        const fileInfo = mockData.files[state.currentFile];
        const status = state.remediationStatus[state.currentFile];

        if (!status.scanned && !status.fixed) {
            diffOriginalCode.innerHTML = `<span class="system-message">Scan code to compare local files.</span>`;
            diffPatchedCode.innerHTML = `<span class="system-message">Scan code to compare local files.</span>`;
            return;
        }

        // Standard comparison algorithm mapping line by line
        const originalLines = fileInfo.code.split('\n');
        const patchedLines = fileInfo.fixedCode.split('\n');

        let leftHTML = '';
        let rightHTML = '';

        // Simple alignment mapping for this demonstration.
        // We compare line by line. Since mock edits are relatively clean blocks:
        let maxLines = Math.max(originalLines.length, patchedLines.length);

        // Precalculated aligned mappings for our mock files
        if (state.currentFile === 'server.js') {
            // Lines 12-14 is string query replacement
            // Lines 17-21 is database error details
            for (let i = 0; i < maxLines; i++) {
                const orig = originalLines[i] || '';
                const patched = patchedLines[i] || '';
                
                if (i >= 12 && i <= 13) {
                    leftHTML += `<span class="diff-line removed">- ${escapeHTML(orig)}</span>\n`;
                    rightHTML += `<span class="diff-line added">+ ${escapeHTML(patchedLines[i] || '')}</span>\n`;
                } else if (i === 14) {
                    leftHTML += `  ${escapeHTML(orig)}\n`;
                    rightHTML += `<span class="diff-line added">+ ${escapeHTML(patchedLines[14] || '')}</span>\n`;
                } else if (i >= 18 && i <= 21) {
                    leftHTML += `<span class="diff-line removed">- ${escapeHTML(orig)}</span>\n`;
                    rightHTML += `<span class="diff-line added">+ ${escapeHTML(patchedLines[i + 1] || '')}</span>\n`;
                } else {
                    let adjustedPatchIndex = i;
                    if (i > 14 && i < 18) {
                        adjustedPatchIndex = i + 1;
                    } else if (i >= 18) {
                        adjustedPatchIndex = i + 4; // adjustment due to extra lines added
                    }
                    leftHTML += `  ${escapeHTML(orig)}\n`;
                    rightHTML += `  ${escapeHTML(patchedLines[adjustedPatchIndex] || '')}\n`;
                }
            }
        } else if (state.currentFile === 'memory_leak.js') {
            // Added global cap limit variables, safety shifting check, and nested closure clean
            for (let i = 0; i < maxLines; i++) {
                const orig = originalLines[i] || '';
                if (i >= 3 && i <= 4) {
                    leftHTML += `<span class="diff-line removed">- ${escapeHTML(orig)}</span>\n`;
                } else if (i >= 12 && i <= 20) {
                    leftHTML += `<span class="diff-line removed">- ${escapeHTML(orig)}</span>\n`;
                } else {
                    leftHTML += `  ${escapeHTML(orig)}\n`;
                }
            }
            for (let i = 0; i < patchedLines.length; i++) {
                const patched = patchedLines[i] || '';
                if (i >= 3 && i <= 5) {
                    rightHTML += `<span class="diff-line added">+ ${escapeHTML(patched)}</span>\n`;
                } else if (i >= 13 && i <= 27) {
                    rightHTML += `<span class="diff-line added">+ ${escapeHTML(patched)}</span>\n`;
                } else {
                    rightHTML += `  ${escapeHTML(patched)}\n`;
                }
            }
        } else if (state.currentFile === 'race_condition.py') {
            // Lock parameter add
            for (let i = 0; i < maxLines; i++) {
                const orig = originalLines[i] || '';
                if (i >= 9 && i <= 14) {
                    leftHTML += `<span class="diff-line removed">- ${escapeHTML(orig)}</span>\n`;
                } else {
                    leftHTML += `  ${escapeHTML(orig)}\n`;
                }
            }
            for (let i = 0; i < patchedLines.length; i++) {
                const patched = patchedLines[i] || '';
                if (i === 7) {
                    rightHTML += `<span class="diff-line added">+ ${escapeHTML(patched)}</span>\n`;
                } else if (i >= 11 && i <= 18) {
                    rightHTML += `<span class="diff-line added">+ ${escapeHTML(patched)}</span>\n`;
                } else {
                    rightHTML += `  ${escapeHTML(patched)}\n`;
                }
            }
        } else if (state.currentFile === 'buffer_overflow.cpp') {
            // Strcpy boundary fix
            for (let i = 0; i < maxLines; i++) {
                const orig = originalLines[i] || '';
                if (i === 7) {
                    leftHTML += `<span class="diff-line removed">- ${escapeHTML(orig)}</span>\n`;
                } else {
                    leftHTML += `  ${escapeHTML(orig)}\n`;
                }
            }
            for (let i = 0; i < patchedLines.length; i++) {
                const patched = patchedLines[i] || '';
                if (i >= 7 && i <= 9) {
                    rightHTML += `<span class="diff-line added">+ ${escapeHTML(patched)}</span>\n`;
                } else {
                    rightHTML += `  ${escapeHTML(patched)}\n`;
                }
            }
        }

        diffOriginalCode.innerHTML = leftHTML;
        diffPatchedCode.innerHTML = rightHTML;
    }

    function escapeHTML(str) {
        return str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    // -------------------------------------------------------------
    // Apply Remediation Patch
    // -------------------------------------------------------------
    function applyPatch() {
        const fileInfo = mockData.files[state.currentFile];
        const status = state.remediationStatus[state.currentFile];

        if (!status.scanned || status.fixed) return;

        // Apply fix code to textarea and internal states
        state.fileStates[state.currentFile] = fileInfo.fixedCode;
        codeTextarea.value = fileInfo.fixedCode;
        updateLineNumbers();

        state.remediationStatus[state.currentFile].fixed = true;

        // Log completion
        addLogLine("success", `Patch file integration successfully executed for ${state.currentFile}.`);
        addLogLine("success", `Microservice build recompiled. 100% test units verified.`);

        // Update explorer and alert indicators
        renderWorkspaceFiles();
        updateFileStatusUI();

        // Switch to code tab and display message
        switchTab('tab-code');
        appendAgentMessage(`Patch successfully merged into \`${state.currentFile}\` workspace tree! The code health diagnostic reports clean runtime parameters.`);
        
        // Redraw diagnostic charts and maps
        renderDiagnostics();
    }

    // -------------------------------------------------------------
    // Diagnostics Dashboard Panel
    // -------------------------------------------------------------
    function renderDiagnostics() {
        const fileInfo = mockData.files[state.currentFile];
        const status = state.remediationStatus[state.currentFile];

        let metrics = fileInfo.metrics.before;
        if (status.fixed) {
            metrics = fileInfo.metrics.after;
        }

        // Animate circular Health Gauge
        animateHealthCircle(metrics.health);

        // Update CVE status cards
        vulnHigh.textContent = metrics.highVulnerabilities;
        vulnMed.textContent = metrics.medVulnerabilities;
        vulnComplexity.textContent = metrics.complexity;

        if (metrics.highVulnerabilities > 0) {
            vulnWarningAlert.className = "vuln-warning-bar";
            vulnWarningAlert.innerHTML = `⚠️ CRITICAL EXPLOIT VECTOR: High threat vectors detected in active directories. Resolving this patch is highly recommended immediately.`;
        } else if (metrics.medVulnerabilities > 0) {
            vulnWarningAlert.className = "vuln-warning-bar";
            vulnWarningAlert.innerHTML = `⚠️ SECURITY AUDIT: Medium security boundaries warning indexes. Check data inputs.`;
        } else {
            vulnWarningAlert.className = "vuln-warning-bar clean";
            vulnWarningAlert.innerHTML = `✅ COMPLIANCE CLEAN: 0 active vulnerabilities caught inside source lines. Code fulfills security baseline specifications.`;
        }

        // Update resource stats
        perfRamVal.textContent = metrics.ram;
        perfCpuVal.textContent = metrics.cpu;

        // Calculate progress percents
        let ramPercent = 5;
        if (metrics.ram.includes("MB")) {
            const rawVal = parseFloat(metrics.ram);
            ramPercent = Math.min(100, Math.max(5, (rawVal / 1000) * 100)); // scale out of 1000MB
        }
        
        let cpuPercent = parseFloat(metrics.cpu) * 8; // Scale percent visually
        cpuPercent = Math.min(100, Math.max(5, cpuPercent));

        perfRamFill.style.width = `${ramPercent}%`;
        perfCpuFill.style.width = `${cpuPercent}%`;
    }

    function animateHealthCircle(targetValue) {
        const radius = healthProgress.r.baseVal.value;
        const circumference = radius * 2 * Math.PI;

        let currentValue = 0;
        const duration = 800; // ms
        const steps = 30;
        const increment = targetValue / steps;
        const intervalTime = duration / steps;

        const timer = setInterval(() => {
            currentValue += increment;
            if (currentValue >= targetValue) {
                currentValue = targetValue;
                clearInterval(timer);
            }
            
            // Render text
            healthValue.textContent = `${Math.round(currentValue)}%`;
            
            // Adjust ring path offset
            const offset = circumference - (currentValue / 100) * circumference;
            healthProgress.style.strokeDashoffset = offset;
        }, intervalTime);

        // Update secondary status text
        if (targetValue >= 90) {
            healthStatusSub.textContent = "HEALTH EXCELLENT";
            healthStatusSub.style.color = "var(--accent-green)";
        } else if (targetValue >= 50) {
            healthStatusSub.textContent = "WARNING LEVEL";
            healthStatusSub.style.color = "var(--accent-orange)";
        } else {
            healthStatusSub.textContent = "CRITICAL STATE";
            healthStatusSub.style.color = "var(--accent-red)";
        }
    }

    // -------------------------------------------------------------
    // Execution Trace Canvas Drawing Visualizer
    // -------------------------------------------------------------
    function drawTraceCanvas() {
        const fileInfo = mockData.files[state.currentFile];
        const status = state.remediationStatus[state.currentFile];
        
        // Stop any running animations
        if (state.canvasAnimationId) {
            cancelAnimationFrame(state.canvasAnimationId);
            state.canvasAnimationId = null;
        }

        // Set dimensions match wrapper
        const width = traceCanvas.parentElement.clientWidth;
        const height = traceCanvas.parentElement.clientHeight;
        traceCanvas.width = width;
        traceCanvas.height = height;

        const ctx = traceCanvas.getContext('2d');
        if (!ctx) return;

        // Fetch theme tokens from CSS variables
        const styles = getComputedStyle(document.documentElement);
        const colorBg = styles.getPropertyValue('--editor-bg').trim() || '#0b0f19';
        const colorBorder = styles.getPropertyValue('--border-color').trim() || '#23314f';
        const colorText = styles.getPropertyValue('--text-primary').trim() || '#ffffff';
        const colorSec = styles.getPropertyValue('--text-secondary').trim() || '#888888';
        const accentCyan = styles.getPropertyValue('--accent-cyan').trim() || '#00e5ff';
        const accentGreen = styles.getPropertyValue('--accent-green').trim() || '#00e676';
        const accentOrange = styles.getPropertyValue('--accent-orange').trim() || '#ff9100';
        const accentRed = styles.getPropertyValue('--accent-red').trim() || '#ff1744';

        // Clear canvas
        ctx.fillStyle = colorBg;
        ctx.fillRect(0, 0, width, height);

        // Setup mock execution nodes
        const nodes = [];
        const traceData = fileInfo.executionTrace;

        // Calculate spacing coordinate points
        const nodeWidth = 140;
        const nodeHeight = 56;
        const spacingX = Math.max(160, (width - (traceData.length * nodeWidth)) / (traceData.length + 1));
        const centerY = height / 2 - 20;

        traceData.forEach((trace, idx) => {
            nodes.push({
                x: spacingX + idx * (nodeWidth + spacingX),
                y: centerY,
                w: nodeWidth,
                h: nodeHeight,
                name: trace.node,
                desc: trace.description,
                status: trace.status
            });
        });

        // Set list details wrapper
        traceDetails.innerHTML = '';
        
        // Dynamic animation frame values
        let offset = 0;

        function animateFlow() {
            ctx.fillStyle = colorBg;
            ctx.fillRect(0, 0, width, height);

            // Draw grid background line
            ctx.strokeStyle = colorBorder;
            ctx.lineWidth = 1;
            for (let i = 0; i < width; i += 20) {
                ctx.beginPath();
                ctx.moveTo(i, 0);
                ctx.lineTo(i, height);
                ctx.stroke();
            }
            for (let j = 0; j < height; j += 20) {
                ctx.beginPath();
                ctx.moveTo(0, j);
                ctx.lineTo(width, j);
                ctx.stroke();
            }

            // Draw connecting lines between nodes first
            for (let i = 0; i < nodes.length - 1; i++) {
                const start = nodes[i];
                const end = nodes[i + 1];

                const startX = start.x + start.w;
                const startY = start.y + start.h / 2;
                const endX = end.x;
                const endY = end.y + end.h / 2;

                // Bezier curve path
                ctx.beginPath();
                ctx.moveTo(startX, startY);
                ctx.bezierCurveTo(startX + spacingX / 2, startY, endX - spacingX / 2, endY, endX, endY);
                ctx.strokeStyle = colorBorder;
                ctx.lineWidth = 3;
                ctx.stroke();

                // Draw moving dashes to simulate execution trigger flows
                ctx.strokeStyle = accentCyan;
                ctx.lineWidth = 2.5;
                ctx.setLineDash([8, 12]);
                ctx.lineDashOffset = -offset;
                ctx.beginPath();
                ctx.moveTo(startX, startY);
                ctx.bezierCurveTo(startX + spacingX / 2, startY, endX - spacingX / 2, endY, endX, endY);
                ctx.stroke();
                ctx.setLineDash([]); // Reset
            }

            offset += 0.8;

            // Draw nodes
            nodes.forEach((node) => {
                // Color mapping
                let edgeColor = colorBorder;
                let bgGradient = ctx.createLinearGradient(node.x, node.y, node.x, node.y + node.h);
                bgGradient.addColorStop(0, colorBg);

                if (node.status === 'entry') {
                    edgeColor = accentGreen;
                } else if (node.status === 'warning') {
                    edgeColor = accentOrange;
                } else if (node.status === 'danger') {
                    edgeColor = status.fixed ? accentGreen : accentRed; // Show green if fixed!
                }

                // Draw rounded box
                ctx.strokeStyle = edgeColor;
                ctx.lineWidth = 2;
                ctx.fillStyle = bgGradient;
                bgGradient.addColorStop(1, '#0e1423');
                
                // Draw rounded rect helper
                drawRoundedRect(ctx, node.x, node.y, node.w, node.h, 6);
                ctx.stroke();
                ctx.fill();

                // Draw text labels
                ctx.fillStyle = colorText;
                ctx.font = `bold 11px ${varToString('--font-display')}`;
                ctx.textAlign = 'center';
                ctx.fillText(node.name, node.x + node.w / 2, node.y + 24);

                ctx.fillStyle = colorSec;
                ctx.font = `9px ${varToString('--font-sans')}`;
                
                let nodeStatusText = node.status.toUpperCase();
                if (node.status === 'danger' && status.fixed) {
                    nodeStatusText = 'RESOLVED';
                }
                ctx.fillText(nodeStatusText, node.x + node.w / 2, node.y + 40);
            });

            state.canvasAnimationId = requestAnimationFrame(animateFlow);
        }

        animateFlow();

        // Render card details list
        traceData.forEach((node) => {
            const card = document.createElement('div');
            let nodeStatusText = node.status.toUpperCase();
            let cardClass = node.status;
            
            if (node.status === 'danger' && status.fixed) {
                nodeStatusText = 'RESOLVED';
                cardClass = 'entry'; // Style as healthy green
            }

            card.className = `trace-detail-card ${cardClass}`;
            card.innerHTML = `
                <span class="trace-node-badge ${cardClass}">${nodeStatusText}</span>
                <span class="trace-node-name">${node.node}</span>
                <span class="trace-node-desc">${node.description}</span>
            `;
            traceDetails.appendChild(card);
        });
    }

    function drawRoundedRect(ctx, x, y, width, height, radius) {
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.lineTo(x + width - radius, y);
        ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
        ctx.lineTo(x + width, y + height - radius);
        ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
        ctx.lineTo(x + radius, y + height - radius);
        ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
        ctx.lineTo(x, y + radius);
        ctx.quadraticCurveTo(x, y, x + radius, y);
        ctx.closePath();
    }

    function varToString(cssVar) {
        return getComputedStyle(document.documentElement).getPropertyValue(cssVar).trim() || 'sans-serif';
    }

    // -------------------------------------------------------------
    // Chat System Handlers
    // -------------------------------------------------------------
    function renderChatHistory() {
        chatConversation.innerHTML = '';
        const history = state.chatHistory[state.currentAgent] || [];
        
        history.forEach(msg => {
            appendChatMessageUI(msg.sender, msg.text, msg.isAgent);
        });
        
        chatConversation.scrollTop = chatConversation.scrollHeight;
    }

    function appendChatMessageUI(sender, text, isAgent) {
        const bubble = document.createElement('div');
        bubble.className = `chat-bubble ${isAgent ? 'agent' : 'user'}`;
        bubble.innerHTML = `
            <span class="bubble-sender">${sender}</span>
            <span class="bubble-text">${text}</span>
        `;
        chatConversation.appendChild(bubble);
        chatConversation.scrollTop = chatConversation.scrollHeight;
    }

    function appendAgentMessage(text) {
        const agent = mockData.agents[state.currentAgent];
        state.chatHistory[state.currentAgent].push({
            sender: agent.name,
            text: text,
            isAgent: true
        });
        appendChatMessageUI(agent.name, text, true);
    }

    function handleChatSubmit(e) {
        e.preventDefault();
        const text = chatInputField.value.trim();
        if (!text) return;

        // Render User Message
        appendChatMessageUI("DEVELOPER", text, false);
        state.chatHistory[state.currentAgent].push({
            sender: "DEVELOPER",
            text: text,
            isAgent: false
        });
        chatInputField.value = '';

        // Generate response with typing delay
        agentPane.classList.add('thinking');
        
        setTimeout(() => {
            agentPane.classList.remove('thinking');
            const reply = getAgentAIResponse(text);
            appendAgentMessage(reply);
        }, 1000 + Math.random() * 800);
    }

    function getAgentAIResponse(query) {
        const q = query.toLowerCase();
        const fileInfo = mockData.files[state.currentFile];
        const status = state.remediationStatus[state.currentFile];
        const agent = state.currentAgent;

        // Check global trigger messages
        for (let i = 0; i < mockData.chat.general.length; i++) {
            const entry = mockData.chat.general[i];
            if (q.includes(entry.trigger)) {
                return entry.response;
            }
        }

        // Custom Agent Specific Answers based on the active file
        const answers = mockData.chat.agentResponses[agent];

        if (q.includes("explain") || q.includes("why") || q.includes("cause") || q.includes("reason")) {
            return `[Regarding ${state.currentFile}] ${answers.explain}`;
        }
        if (q.includes("vuln") || q.includes("cve") || q.includes("security") || q.includes("safe") || q.includes("threat")) {
            return `[Vulnerability Assessment] ${answers.vulnerability}`;
        }
        if (q.includes("optimize") || q.includes("perf") || q.includes("ram") || q.includes("memory") || q.includes("speed")) {
            return `[Remediation Strategy] ${answers.optimize}`;
        }
        if (q.includes("how to fix") || q.includes("patch") || q.includes("code")) {
            return `To apply the safe patch, navigate to the **Split Diff View** tab and review the changes side-by-side, or click the **'Apply Agent Patch'** button below the code editor.`;
        }

        // Default intelligent catch-all response
        return `I've analyzed your question. As ${mockData.agents[agent].name}, my direct assessment of \`${state.currentFile}\` points to trace patterns indicating a ${fileInfo.bugType} scenario. 
        \nCurrently, this file has remediation status: **${status.fixed ? 'FULLY RESOLVED' : status.scanned ? 'SCANNED / UNPATCHED' : 'UNSCANNED'}.**
        \nIs there a specific section or execution trace node you would like me to unpack further?`;
    }

    // -------------------------------------------------------------
    // RUN APP
    // -------------------------------------------------------------
    init();
});
