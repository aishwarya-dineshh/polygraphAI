// app.js - Main Application Controller combining UI, Serial, and Tracking

document.addEventListener('DOMContentLoaded', () => {
    console.clear();
    console.log('═══════════════════════════════════════════════');
    console.log('🚀 POLYGRAPH.AI - INITIALIZATION STARTED');
    console.log('═══════════════════════════════════════════════');
    console.log('✅ DOM Content Loaded');
    console.log('Global aiEngine available:', !!window.aiEngine);

    // --- DOM Elements ---
    const views = {
        setup: document.getElementById('setupView'),
        calibration: document.getElementById('calibrationView'),
        analysis: document.getElementById('analysisView'),
        results: document.getElementById('resultsView'),
        archive: document.getElementById('archiveView')
    };

    const subjectNameInput = document.getElementById('subjectName');
    const subjectAgeInput = document.getElementById('subjectAge');
    const interrogationDateInput = document.getElementById('interrogationDate');
    const subjectCrimeInput = document.getElementById('subjectCrime');
    if (interrogationDateInput) interrogationDateInput.valueAsDate = new Date();

    // Buttons
    const btnConnectHardware = document.getElementById('btnConnectHardware');
    const btnViewArchives = document.getElementById('btnViewArchives');
    const btnBeginInterrogation = document.getElementById('btnBeginInterrogation');
    const btnSaveNext = document.getElementById('btnSaveNext');
    const btnEndAnalysis = document.getElementById('btnEndAnalysis');
    const btnSaveReport = document.getElementById('btnSaveReport');
    const btnReset = document.getElementById('btnReset');
    const btnBackToSetup = document.getElementById('btnBackToSetup');

    // UI Feedback
    const pulseCanvas = document.getElementById('pulseCanvas');
    const bpmValue = document.getElementById('bpmValue');
    const bpValue = document.getElementById('bpValue');
    const webcamVideo = document.getElementById('webcamVideo');
    const trackingCanvas = document.getElementById('trackingCanvas');

    // --- Voice Interrogation System (Manual) ---
    let recognition = null;
    let isListening = false;
    let currentMicTarget = null; // 'police' or 'suspect'
    let previousText = ''; // stores the text before current recognition started
    const voiceStatus = document.getElementById('voiceStatus');
    const btnRecordPolice = document.getElementById('btnRecordPolice');
    const btnRecordSuspect = document.getElementById('btnRecordSuspect');
    const policeInput = document.getElementById('policeInput');
    const suspectInput = document.getElementById('suspectInput');

    if ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window) {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        recognition.onstart = function() {
            isListening = true;
            if (voiceStatus) {
                voiceStatus.textContent = currentMicTarget === 'police' ? '[ 🎙️ POLICE MIC ON ]' : '[ 🎙️ SUSPECT MIC ON ]';
                voiceStatus.style.color = currentMicTarget === 'police' ? 'var(--neon-blue)' : 'var(--neon-red)';
            }
            if (currentMicTarget === 'police') {
                previousText = policeInput.value ? policeInput.value + (policeInput.value.endsWith(' ') ? '' : ' ') : '';
                btnRecordPolice.classList.add('active');
                btnRecordPolice.textContent = '[🛑 STOP RECORDING]';
            } else {
                previousText = suspectInput.value ? suspectInput.value + (suspectInput.value.endsWith(' ') ? '' : ' ') : '';
                btnRecordSuspect.classList.add('active');
                btnRecordSuspect.textContent = '[🛑 STOP RECORDING]';
            }
        };

        recognition.onresult = function(event) {
            let interimTranscript = '';
            let finalTranscript = '';

            for (let i = event.resultIndex; i < event.results.length; ++i) {
                if (event.results[i].isFinal) {
                    finalTranscript += event.results[i][0].transcript;
                } else {
                    interimTranscript += event.results[i][0].transcript;
                }
            }
            
            const targetInput = currentMicTarget === 'police' ? policeInput : suspectInput;
            if(targetInput) {
                targetInput.value = previousText + (finalTranscript || interimTranscript);
            }
        };

        recognition.onerror = function(event) {
            console.error('Speech recognition error', event.error);
            if (voiceStatus) {
                voiceStatus.textContent = '[ MIC ERROR ]';
                voiceStatus.style.color = 'var(--neon-yellow)';
            }
        };

        recognition.onend = function() {
            isListening = false;
            if (voiceStatus) {
                voiceStatus.textContent = '[ MIC OFF ]';
                voiceStatus.style.color = 'var(--neon-blue)';
            }
            btnRecordPolice.classList.remove('active');
            btnRecordPolice.textContent = '[🎙️ RECORD QUESTION]';
            btnRecordSuspect.classList.remove('active');
            btnRecordSuspect.textContent = '[🎙️ RECORD ANSWER]';
        };
    } else {
        console.warn('Speech Recognition API not supported in this browser.');
        if (btnRecordPolice) btnRecordPolice.disabled = true;
        if (btnRecordSuspect) btnRecordSuspect.disabled = true;
    }

    function toggleRecording(target) {
        if (!recognition) return;
        
        if (isListening) {
            recognition.stop();
            if (currentMicTarget !== target) {
                // Give it a moment to stop before starting the new target
                setTimeout(() => {
                    currentMicTarget = target;
                    recognition.start();
                }, 400);
            } else {
                currentMicTarget = null;
            }
        } else {
            currentMicTarget = target;
            if (target === 'police') policeInput.value = '';
            if (target === 'suspect') suspectInput.value = '';
            recognition.start();
        }
    }

    if(btnRecordPolice) btnRecordPolice.addEventListener('click', () => toggleRecording('police'));
    if(btnRecordSuspect) btnRecordSuspect.addEventListener('click', () => toggleRecording('suspect'));

    // App State Control
    let eyeTracker = null;
    let currentCalibQuestion = 0;
    let currentAnalysisQuestion = 0;
    let analysisInterval = null;

    // store Q&A during analysis for follow-up generation
    let analysisResponses = [];
    
    // store session biometric averages
    let sessionTotalBlinks = 0;
    let sessionTotalSaccades = 0;
    let sessionTickCount = 0;
    let lastAnalysisQuestion = null;

    // Canvas contexts
    const pulseCtx = pulseCanvas.getContext('2d');

    // Resize canvases
    function resizeCanvases() {
        pulseCanvas.width = pulseCanvas.parentElement.clientWidth;
        pulseCanvas.height = pulseCanvas.parentElement.clientHeight;
    }
    window.addEventListener('resize', resizeCanvases);
    resizeCanvases();

    // --- Graph Rendering ---
    function drawPulseGraph(buffer) {
        pulseCtx.clearRect(0, 0, pulseCanvas.width, pulseCanvas.height);

        // Draw grid
        pulseCtx.strokeStyle = 'rgba(0, 243, 255, 0.1)';
        pulseCtx.lineWidth = 1;
        pulseCtx.beginPath();
        for (let i = 0; i < pulseCanvas.height; i += 20) {
            pulseCtx.moveTo(0, i);
            pulseCtx.lineTo(pulseCanvas.width, i);
        }
        pulseCtx.stroke();

        // Draw data
        pulseCtx.strokeStyle = '#00f3ff';
        pulseCtx.lineWidth = 2;
        pulseCtx.beginPath();

        const step = pulseCanvas.width / buffer.length;

        // Find min/max to normalize
        let min = Math.min(...buffer.filter(v => v > 0));
        let max = Math.max(...buffer);
        if (min === max) { min = 0; max = 1023; } // fallback
        const range = max - min || 1;

        for (let i = 0; i < buffer.length; i++) {
            const val = buffer[i];
            const x = i * step;
            // Normalize and scale to height
            const normalized = (val - min) / range;
            const y = pulseCanvas.height - (normalized * (pulseCanvas.height - 20)) - 10;

            if (i === 0) pulseCtx.moveTo(x, y);
            else pulseCtx.lineTo(x, y);
        }
        pulseCtx.stroke();
    }


    // --- Hardware Events ---
    window.customSerial.onConnect(() => {
        btnConnectHardware.textContent = "[CONNECTED]";
        btnConnectHardware.classList.add('primary');
        btnConnectHardware.classList.remove('secondary');
        checkSetupReady();
    });

    window.customSerial.onDisconnect(() => {
        btnConnectHardware.textContent = "[+] CONNECT COM PORT";
        btnConnectHardware.classList.remove('primary');
        btnConnectHardware.classList.add('secondary');
        checkSetupReady();
    });

    window.customSerial.onData((bpm, buffer, raw, bp) => {
        bpmValue.textContent = bpm;
        if(bpValue && bp) bpValue.textContent = bp;
        drawPulseGraph(buffer);
    });

    // --- UI Logic ---
    function switchView(viewName) {
        console.log(`🎬 Switching view to: ${viewName}`);
        Object.entries(views).forEach(([name, v]) => {
            if (v) {
                v.classList.remove('active');
                v.classList.add('hidden');
            }
        });
        if (views[viewName]) {
            views[viewName].classList.remove('hidden');
            views[viewName].classList.add('active');
            console.log(`✅ ${viewName} view is now active`);
        } else {
            console.error(`❌ View "${viewName}" not found! Available views:`, Object.keys(views));
        }
    }

    function checkSetupReady() {
        const isFilled = subjectNameInput.value.trim() !== '' && 
                         subjectAgeInput.value.trim() !== '' && 
                         interrogationDateInput.value.trim() !== '' && 
                         subjectCrimeInput.value.trim() !== '';
        // Allow proceeding if text fields are filled, even without hardware
        if (isFilled) {
            btnBeginInterrogation.disabled = false;
        } else {
            btnBeginInterrogation.disabled = true;
        }
    }

    subjectNameInput.addEventListener('input', checkSetupReady);
    if(subjectAgeInput) subjectAgeInput.addEventListener('input', checkSetupReady);
    if(interrogationDateInput) interrogationDateInput.addEventListener('input', checkSetupReady);
    if(subjectCrimeInput) subjectCrimeInput.addEventListener('input', checkSetupReady);
    btnConnectHardware.addEventListener('click', async () => {
        if (!window.customSerial.connected) {
            // If the user cancels the serial prompt or browser doesn't support it,
            // fallback to mockup mode for demonstration purposes.
            try {
                if (navigator.serial) {
                    const success = await window.customSerial.connect();
                    if (!success) window.customSerial.testConnection();
                } else {
                    alert("Web Serial API not supported in this browser. Running in Simulation Mode.");
                    window.customSerial.testConnection();
                }
            } catch (e) {
                window.customSerial.testConnection();
            }
        }
    });

    btnBeginInterrogation.addEventListener('click', async () => {
        console.log('🔴 INTERROGATION START CLICKED');
        
        switchView('analysis');
        currentAnalysisQuestion = 0;
        analysisResponses = [];

        // first setup
        lastAnalysisQuestion = null;
        policeInput.value = '';
        suspectInput.value = '';
        
        sessionTotalBlinks = 0;
        sessionTotalSaccades = 0;
        sessionTickCount = 0;

        // FINALLY attempt camera access (this will prompt for permissions)
        console.log('📹 Starting webcam access...');
        let camSuccess = false;
        if (!eyeTracker) {
            eyeTracker = new window.EyeTracker(webcamVideo, trackingCanvas);
            try {
                camSuccess = await eyeTracker.start();
                if (camSuccess) {
                    console.log('✅ Webcam started successfully');
                } else {
                    console.warn('⚠️ Webcam start returned false - may be unavailable');
                }
            } catch (e) {
                console.warn('⚠️ Webcam error:', e.message);
            }
        } else {
            camSuccess = eyeTracker.trackingActive;
        }

        if (!camSuccess) {
            alert("CRITICAL ERROR: Webcam access failed or was denied. The system requires an active camera to track eye movement for deception analysis. (Ensure you are running this on a secure local server, not just a double-clicked file).");
            switchView('setup');
            return; // stop execution, do not start analysis
        }

        // Start realtime analysis tick loop
        startAnalysisLoop();
        console.log('✅ ANALYSIS PHASE READY');
    });

    btnSaveNext.addEventListener('click', async () => {
        if (recognition && isListening) {
            try { recognition.stop(); } catch(e) {}
        }
        
        const q = policeInput.value.trim();
        const a = suspectInput.value.trim();

        if (q || a) {
            analysisResponses.push({ question: q, answer: a });
        }
        
        // clear inputs for next
        policeInput.value = '';
        suspectInput.value = '';
    });

    btnEndAnalysis.addEventListener('click', () => {
        if (recognition && isListening) {
            try { recognition.stop(); } catch(e) {}
        }
        clearInterval(analysisInterval);

        // Double check hardware is still active before giving a result
        if (!eyeTracker || !eyeTracker.trackingActive) {
            alert("INTERROGATION ABORTED: Camera connection lost during analysis. Cannot generate valid probability.");
            switchView('setup');
            return;
        }

        showResults();
    });

    function startAnalysisLoop() {
        const stressFill = document.getElementById('stressFill');
        const eyeShiftScore = document.getElementById('eyeShiftScore');
        const ptvScore = document.getElementById('ptvScore');

        analysisInterval = setInterval(() => {
            const saccades = eyeTracker ? eyeTracker.saccadesPerSec : 0;
            const blinks = eyeTracker ? eyeTracker.blinksPerSec : 0;
            const bpm = window.customSerial.currentBpm;
            
            sessionTotalSaccades += saccades;
            sessionTotalBlinks += blinks;
            sessionTickCount++;

            const stress = window.aiEngine.analyzeRealTme(bpm, saccades, blinks);


            // UI Updates
            stressFill.style.width = stress + '%';
            if (stress > 70) stressFill.style.background = 'var(--neon-red)';
            else if (stress > 30) stressFill.style.background = 'var(--neon-yellow)';
            else stressFill.style.background = '#00ff00';

            // Eye text
            if (saccades > 3) {
                eyeShiftScore.textContent = "ERRATIC";
                eyeShiftScore.style.color = "var(--neon-red)";
            } else {
                eyeShiftScore.textContent = "NORMAL";
                eyeShiftScore.style.color = "var(--neon-blue)";
            }

            // Pulse text
            const diff = bpm - window.aiEngine.avgBaselinePulse;
            if (diff > 15) {
                ptvScore.textContent = "PEAK";
                ptvScore.style.color = "var(--neon-red)";
            } else {
                ptvScore.textContent = "STABLE";
                ptvScore.style.color = "var(--neon-blue)";
            }

        }, 1000);
    }

    // --- Results Phase ---
    function showResults() {
        // UI Updates
        switchView('results');

        const resultData = window.aiEngine.calculateFinalProbability();
        const probText = document.getElementById('finalProbability');
        const probCircle = document.getElementById('probCircle');
        const rationaleList = document.getElementById('rationaleList');

        // Animate Probability Number
        let currentProb = 0;
        const targetProb = parseFloat(resultData.probability);
        const animInterval = setInterval(() => {
            currentProb += targetProb / 40; // 40 steps
            if (currentProb >= targetProb) {
                currentProb = targetProb;
                clearInterval(animInterval);
            }
            probText.textContent = currentProb.toFixed(1);
        }, 50);

        // Set Circle
        requestAnimationFrame(() => {
            probCircle.style.strokeDasharray = `${targetProb}, 100`;
            if (targetProb > 70) probCircle.style.stroke = "var(--neon-red)";
            else if (targetProb > 40) probCircle.style.stroke = "var(--neon-yellow)";
            else probCircle.style.stroke = "#00ff00";
        });

        // Set Rationale
        rationaleList.innerHTML = '';
        resultData.reasons.forEach(r => {
            const li = document.createElement('li');
            li.textContent = r;
            rationaleList.appendChild(li);
        });
    }

    btnReset.addEventListener('click', () => {
        location.reload(); // Quickest way to safely reset all states
    });

    // --- Archive Logic ---
    if(btnViewArchives) btnViewArchives.addEventListener('click', () => {
        switchView('archive');
        loadArchives();
    });

    if(btnBackToSetup) btnBackToSetup.addEventListener('click', () => {
        switchView('setup');
    });

    if(btnSaveReport) btnSaveReport.addEventListener('click', () => {
        const avgBlinks = sessionTickCount > 0 ? (sessionTotalBlinks / sessionTickCount).toFixed(2) : 0;
        const avgSaccades = sessionTickCount > 0 ? (sessionTotalSaccades / sessionTickCount).toFixed(2) : 0;
        
        const report = {
            id: Date.now().toString(),
            name: subjectNameInput.value.trim(),
            age: subjectAgeInput ? subjectAgeInput.value.trim() : 'N/A',
            date: interrogationDateInput ? interrogationDateInput.value : 'N/A',
            crime: subjectCrimeInput ? subjectCrimeInput.value.trim() : 'N/A',
            probability: document.getElementById('finalProbability').textContent,
            avgBlinks: avgBlinks,
            avgSaccades: avgSaccades,
            transcript: analysisResponses
        };

        const existing = JSON.parse(localStorage.getItem('polygraph_archives') || '[]');
        existing.push(report);
        localStorage.setItem('polygraph_archives', JSON.stringify(existing));
        
        alert('Report Saved Successfully!');
        btnSaveReport.disabled = true;
        btnSaveReport.textContent = '[ ✔️ SAVED ]';
    });

    function loadArchives() {
        const archiveList = document.getElementById('archiveList');
        if (!archiveList) return;
        
        archiveList.innerHTML = '';
        const existing = JSON.parse(localStorage.getItem('polygraph_archives') || '[]');
        
        if (existing.length === 0) {
            archiveList.innerHTML = '<p style="color:var(--neon-blue); text-align:center;">No records found.</p>';
            return;
        }

        // reverse to show newest first
        existing.reverse().forEach(record => {
            const card = document.createElement('div');
            card.className = 'archive-card';
            
            let qnaHtml = record.transcript.map(item => `
                <div style="margin-bottom:8px; font-size:0.85rem;">
                    <span style="color:var(--neon-blue);">Q: ${item.question}</span><br>
                    <span style="color:var(--neon-red);">A: ${item.answer}</span>
                </div>
            `).join('');

            card.innerHTML = `
                <div style="border: 1px solid var(--neon-blue); padding: 15px; margin-bottom: 15px; background: rgba(0,243,255,0.05);">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                        <div>
                            <h3 style="color:white; margin:0 0 5px 0;">${record.name} (Age: ${record.age})</h3>
                            <p style="color:var(--neon-blue); margin:0 0 5px 0; font-size:0.85rem;">Crime: ${record.crime}</p>
                            <p style="color:var(--neon-blue); margin:0 0 10px 0; font-size:0.8rem;">Date: ${record.date}</p>
                        </div>
                        <div style="text-align:right;">
                            <span style="font-size:1.5rem; font-weight:bold; color:${record.probability > 70 ? 'var(--neon-red)' : 'var(--neon-green)'}">${record.probability}%</span>
                            <div style="font-size:0.7rem; color:#aaa;">Deception</div>
                        </div>
                    </div>
                    <div style="display:flex; gap:20px; font-size:0.8rem; margin-bottom:15px; color:#ddd;">
                        <span>Avg Blinks: ${record.avgBlinks}/s</span>
                        <span>Avg Saccades: ${record.avgSaccades}/s</span>
                    </div>
                    <div style="border-top:1px dashed var(--neon-blue); padding-top:10px; max-height:150px; overflow-y:auto;">
                        ${qnaHtml || '<span style="color:#666;">No transcript recorded.</span>'}
                    </div>
                    <button class="cyber-button danger btn-delete-record" data-id="${record.id}" style="font-size:0.7rem; padding:5px 10px; margin-top:10px;">[ DELETE RECORD ]</button>
                </div>
            `;
            archiveList.appendChild(card);
        });

        document.querySelectorAll('.btn-delete-record').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.target.getAttribute('data-id');
                deleteRecord(id);
            });
        });
    }

    function deleteRecord(id) {
        if(!confirm('Are you sure you want to delete this record?')) return;
        let existing = JSON.parse(localStorage.getItem('polygraph_archives') || '[]');
        existing = existing.filter(r => r.id !== id);
        localStorage.setItem('polygraph_archives', JSON.stringify(existing));
        loadArchives();
    }

});
