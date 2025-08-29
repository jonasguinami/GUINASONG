/**
 * SCRIPT PARA O PLAYER DE ÁUDIO AVANÇADO
 * - Funcionalidades: Upload, Play/Pause, Progresso, Volume, Velocidade, EQ, Balanço e Reverb.
 * - CORRIGIDO: Lógica de inicialização do Canvas para garantir que o visualizador apareça.
 * - ATUALIZADO: Função de reset agora inclui EQ, Balanço e Reverb.
 * - NOVO: Adicionada funcionalidade de download do áudio com efeitos.
 */
document.addEventListener('DOMContentLoaded', () => {
    // --- 1. SELEÇÃO DOS ELEMENTOS DO DOM ---
    const fileUploader = document.getElementById('fileUploader');
    const uploadScreen = document.getElementById('uploadScreen');
    const player = document.getElementById('player');
    const audioPlayer = document.getElementById('audioPlayer');
    const songTitle = document.getElementById('songTitle');
    const songArtist = document.getElementById('songArtist');

    // Controles
    const playPauseBtn = document.getElementById('playPauseBtn');
    const playPauseIcon = document.getElementById('playPauseIcon');
    const progressBar = document.getElementById('progressBar');
    const currentTimeEl = document.getElementById('currentTime');
    const durationEl = document.getElementById('duration');
    const volumeSlider = document.getElementById('volumeSlider');
    const volumeIcon = document.getElementById('volumeIcon');
    const speedControl = document.getElementById('speedControl');

    // Sliders de EQ
    const bassSlider = document.getElementById('bass');
    const midsSlider = document.getElementById('mids');
    const trebleSlider = document.getElementById('treble');
    const resetEqBtn = document.getElementById('resetEQ');

    // Sliders de Efeitos
    const panningSlider = document.getElementById('panning');
    const reverbSlider = document.getElementById('reverb');
    const allSliders = [progressBar, volumeSlider, bassSlider, midsSlider, trebleSlider, panningSlider, reverbSlider];

    // Canvas
    const canvas = document.getElementById('visualizer');
    const ctx = canvas.getContext('2d');

    // --- INÍCIO: NOVOS ELEMENTOS PARA DOWNLOAD ---
    const downloadBtn = document.getElementById('downloadBtn');
    const downloadStatus = document.getElementById('downloadStatus');
    // --- FIM: NOVOS ELEMENTOS PARA DOWNLOAD ---

    // --- 2. ESTADO E WEB AUDIO API ---
    let audioContext, source, analyser;
    let bassFilter, midFilter, trebleFilter;
    let pannerNode, convolverNode, wetGainNode, dryGainNode;
    let isPlaying = false;
    let animationFrameId;

    // --- 3. FUNÇÕES PRINCIPAIS ---

    /**
     * Define as dimensões internas do canvas para corresponder ao seu tamanho CSS.
     */
    function resizeCanvas() {
        if (canvas) {
            canvas.width = canvas.offsetWidth;
            canvas.height = canvas.offsetHeight;
        }
    }
    window.addEventListener('resize', resizeCanvas);


    /**
     * Inicializa a Web Audio API e todos os nós de áudio.
     */
    function setupAudioAPI() {
        if (audioContext) return;

        audioContext = new(window.AudioContext || window.webkitAudioContext)();

        // Nós de EQ e Analisador
        analyser = audioContext.createAnalyser();
        analyser.fftSize = 256;
        bassFilter = audioContext.createBiquadFilter();
        bassFilter.type = 'lowshelf';
        bassFilter.frequency.value = 250;
        midFilter = audioContext.createBiquadFilter();
        midFilter.type = 'peaking';
        midFilter.frequency.value = 1000;
        midFilter.Q.value = 1;
        trebleFilter = audioContext.createBiquadFilter();
        trebleFilter.type = 'highshelf';
        trebleFilter.frequency.value = 3000;

        // Nós para Efeitos
        pannerNode = audioContext.createStereoPanner();
        dryGainNode = audioContext.createGain();
        wetGainNode = audioContext.createGain();
        wetGainNode.gain.value = 0;
        convolverNode = audioContext.createConvolver();
        convolverNode.buffer = createReverbImpulseResponse();

        // Conexão da Cadeia de Áudio
        source = audioContext.createMediaElementSource(audioPlayer);

        source.connect(bassFilter)
            .connect(midFilter)
            .connect(trebleFilter)
            .connect(pannerNode)
            .connect(analyser);

        analyser.connect(dryGainNode).connect(audioContext.destination);
        analyser.connect(convolverNode).connect(wetGainNode).connect(audioContext.destination);
    }

    /**
     * Gera um impulso de reverb simples para simular um ambiente.
     */
    function createReverbImpulseResponse() {
        // A criação do audioContext foi movida para setupAudioAPI para garantir que ele exista.
        if (!audioContext) {
             audioContext = new(window.AudioContext || window.webkitAudioContext)();
        }
        const sampleRate = audioContext.sampleRate;
        const duration = 2;
        const decay = 5;
        const impulse = audioContext.createBuffer(2, sampleRate * duration, sampleRate);
        for (let i = 0; i < 2; i++) {
            const channel = impulse.getChannelData(i);
            for (let j = 0; j < channel.length; j++) {
                channel[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / channel.length, decay);
            }
        }
        return impulse;
    }

    /**
     * Alterna entre tocar e pausar a música.
     */
    function togglePlayPause() {
        if (audioContext && audioContext.state === 'suspended') {
            audioContext.resume();
        }
        isPlaying = !isPlaying;
        if (isPlaying) {
            audioPlayer.play();
            playPauseIcon.className = 'fa-solid fa-pause';
            playPauseBtn.setAttribute('aria-label', 'Pausar');
            startVisualizer();
        } else {
            audioPlayer.pause();
            playPauseIcon.className = 'fa-solid fa-play';
            playPauseBtn.setAttribute('aria-label', 'Tocar');
            cancelAnimationFrame(animationFrameId);
        }
    }

    /**
     * Formata o tempo de segundos para o formato MM:SS.
     */
    function formatTime(seconds) {
        const minutes = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${minutes}:${secs < 10 ? '0' : ''}${secs}`;
    }

    /**
     * Atualiza o preenchimento visual de qualquer slider.
     */
    function updateSliderFill(slider) {
        const min = slider.min || 0;
        const max = slider.max || 100;
        const value = slider.value;
        const percentage = ((value - min) / (max - min)) * 100;
        slider.style.setProperty('--value-percent', `${percentage}%`);
    }

    /**
     * Reseta todos os sliders de ajuste (EQ, Balanço, Reverb) para os valores padrão.
     */
    function resetAllAdjustments() {
        // --- Resetar EQ ---
        bassSlider.value = 0;
        midsSlider.value = 0;
        trebleSlider.value = 0;

        if (bassFilter) bassFilter.gain.value = 0;
        if (midFilter) midFilter.gain.value = 0;
        if (trebleFilter) trebleFilter.gain.value = 0;

        updateSliderFill(bassSlider);
        updateSliderFill(midsSlider);
        updateSliderFill(trebleSlider);

        // --- Resetar Balanço (Panning) ---
        panningSlider.value = 0;
        if (pannerNode) pannerNode.pan.value = 0;
        updateSliderFill(panningSlider);

        // --- Resetar Ambiente (Reverb) ---
        reverbSlider.value = 0;
        if (wetGainNode && dryGainNode) {
            wetGainNode.gain.value = 0;
            dryGainNode.gain.value = 1;
        }
        updateSliderFill(reverbSlider);
    }

    /**
 * Inicia o loop de animação do visualizador de áudio com efeito suave e simétrico.
 */
function startVisualizer() {
    // Configurações do visualizador para fácil ajuste
    const config = {
        smoothing: 0.85,      // Fator de suavização (0 a 1). Quanto maior, mais suave.
        barWidthMultiplier: 2.5, // Multiplicador da largura da barra.
        barSpacing: 2,        // Espaçamento em pixels entre as barras.
        heightMultiplier: 0.6, // Multiplicador da altura (ondas menores).
        // Cores do degradê (roxo escuro para magenta vibrante)
        startColor: { r: 106, g: 90, b: 249 }, // Cor para sons baixos
        endColor: { r: 209, g: 58, b: 189 }  // Cor para sons altos
    };

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    // Array para armazenar os valores suavizados da animação anterior
    let smoothedDataArray = new Uint8Array(bufferLength);

    /**
     * Interpola duas cores para criar o efeito de degradê.
     * @param {object} color1 - Objeto de cor inicial {r, g, b}.
     * @param {object} color2 - Objeto de cor final {r, g, b}.
     * @param {number} factor - Fator de interpolação (0 a 1).
     * @returns {string} - String de cor no formato "rgb(r, g, b)".
     */
    function interpolateColor(color1, color2, factor) {
        const r = Math.round(color1.r + factor * (color2.r - color1.r));
        const g = Math.round(color1.g + factor * (color2.g - color1.g));
        const b = Math.round(color1.b + factor * (color2.b - color1.b));
        return `rgb(${r}, ${g}, ${b})`;
    }

    /**
     * O loop principal de animação que desenha o visualizador.
     */
    function animate() {
        animationFrameId = requestAnimationFrame(animate);

        // Obtém os dados de frequência do áudio
        analyser.getByteFrequencyData(dataArray);

        // Limpa o canvas antes de desenhar o novo quadro
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const barWidth = (canvas.width / bufferLength) * config.barWidthMultiplier;
        const centerX = canvas.width / 2;
        
        // Desenha as barras de forma simétrica a partir do centro
        for (let i = 0; i < bufferLength; i++) {
            // Aplica o algoritmo de suavização
            const rawValue = dataArray[i];
            const previousValue = smoothedDataArray[i];
            const smoothedValue = previousValue + (rawValue - previousValue) * (1 - config.smoothing);
            smoothedDataArray[i] = smoothedValue;

            // Calcula a altura da barra com o multiplicador para deixá-la menor
            let barHeight = smoothedValue * config.heightMultiplier;
            
            // Ignora barras muito pequenas para um visual mais limpo
            if (barHeight < 1) continue;

            // Calcula a intensidade para o degradê (0 a 1)
            const intensity = Math.min(barHeight / 150, 1);
            const color = interpolateColor(config.startColor, config.endColor, intensity);

            // Calcula a posição X para a barra da direita e da esquerda
            const xRight = centerX + i * (barWidth + config.barSpacing);
            const xLeft = centerX - (i + 1) * (barWidth + config.barSpacing);
            
            ctx.beginPath();
            ctx.lineWidth = barWidth;
            ctx.strokeStyle = color;
            ctx.lineCap = 'round'; // Pontas arredondadas para um visual suave

            // Desenha a barra da direita
            if (xRight <= canvas.width) {
                ctx.moveTo(xRight, canvas.height);
                ctx.lineTo(xRight, canvas.height - barHeight);
            }

            // Desenha a barra da esquerda (espelhada)
            if (xLeft >= 0) {
                ctx.moveTo(xLeft, canvas.height);
                ctx.lineTo(xLeft, canvas.height - barHeight);
            }
            
            ctx.stroke();
        }
    }

    // Inicia o loop de animação
    animate();
}


    // --- INÍCIO: NOVO CÓDIGO PARA DOWNLOAD ---

    /**
     * Processa e baixa o áudio com os efeitos aplicados.
     */
    async function processAndDownloadAudio() {
        if (!audioPlayer.src || !audioContext) {
            downloadStatus.textContent = 'Carregue um áudio primeiro.';
            return;
        }

        downloadBtn.disabled = true;
        downloadStatus.textContent = 'Preparando áudio...';

        try {
            // 1. Pega os dados do áudio que já está carregado
            const response = await fetch(audioPlayer.src);
            const arrayBuffer = await response.arrayBuffer();
            const originalAudioBuffer = await audioContext.decodeAudioData(arrayBuffer);
            
            downloadStatus.textContent = 'Processando efeitos...';

            // 2. Cria um contexto de áudio offline
            const offlineCtx = new OfflineAudioContext(
                originalAudioBuffer.numberOfChannels,
                originalAudioBuffer.length,
                originalAudioBuffer.sampleRate
            );

            // 3. Recria a fonte e toda a cadeia de efeitos no contexto offline
            const offlineSource = offlineCtx.createBufferSource();
            offlineSource.buffer = originalAudioBuffer;

            const offlineBass = offlineCtx.createBiquadFilter();
            offlineBass.type = 'lowshelf';
            offlineBass.frequency.value = 250;
            offlineBass.gain.value = bassSlider.value;

            const offlineMid = offlineCtx.createBiquadFilter();
            offlineMid.type = 'peaking';
            offlineMid.frequency.value = 1000;
            offlineMid.Q.value = 1;
            offlineMid.gain.value = midsSlider.value;

            const offlineTreble = offlineCtx.createBiquadFilter();
            offlineTreble.type = 'highshelf';
            offlineTreble.frequency.value = 3000;
            offlineTreble.gain.value = trebleSlider.value;

            const offlinePanner = offlineCtx.createStereoPanner();
            offlinePanner.pan.value = panningSlider.value;

            const offlineDry = offlineCtx.createGain();
            const offlineWet = offlineCtx.createGain();
            const reverbValue = parseFloat(reverbSlider.value);
            offlineWet.gain.value = reverbValue;
            offlineDry.gain.value = 1 - (reverbValue * 0.5);

            const offlineReverb = offlineCtx.createConvolver();
            offlineReverb.buffer = convolverNode.buffer;

            // 4. Conecta todos os nós offline
            offlineSource.connect(offlineBass).connect(offlineMid).connect(offlineTreble).connect(offlinePanner);
            offlinePanner.connect(offlineDry).connect(offlineCtx.destination);
            offlinePanner.connect(offlineReverb).connect(offlineWet).connect(offlineCtx.destination);

            // 5. Inicia o processamento
            offlineSource.start(0);
            const renderedBuffer = await offlineCtx.startRendering();

            // 6. Converte para WAV e inicia o download
            const wavBlob = bufferToWave(renderedBuffer);
            const url = URL.createObjectURL(wavBlob);

            const a = document.createElement('a');
            a.style.display = 'none';
            a.href = url;
            a.download = `${songTitle.textContent || 'audio'}-editado.wav`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            a.remove();

            downloadStatus.textContent = 'Download concluído!';
            setTimeout(() => { downloadStatus.textContent = '' }, 4000);

        } catch (error) {
            console.error('Erro ao processar o áudio:', error);
            downloadStatus.textContent = 'Ocorreu um erro.';
        } finally {
            downloadBtn.disabled = false;
        }
    }

    /**
     * Converte um AudioBuffer para um Blob no formato WAV.
     */
    function bufferToWave(abuffer) {
        let numOfChan = abuffer.numberOfChannels,
            length = abuffer.length * numOfChan * 2 + 44,
            buffer = new ArrayBuffer(length),
            view = new DataView(buffer),
            channels = [],
            i, sample,
            offset = 0,
            pos = 0;

        function setUint16(data) { view.setUint16(pos, data, true); pos += 2; }
        function setUint32(data) { view.setUint32(pos, data, true); pos += 4; }

        setUint32(0x46464952); // "RIFF"
        setUint32(length - 8); 
        setUint32(0x45564157); // "WAVE"
        setUint32(0x20746d66); // "fmt "
        setUint32(16);
        setUint16(1);
        setUint16(numOfChan);
        setUint32(abuffer.sampleRate);
        setUint32(abuffer.sampleRate * 2 * numOfChan);
        setUint16(numOfChan * 2);
        setUint16(16);
        setUint32(0x61746164); // "data"
        setUint32(length - pos - 4);

        for (i = 0; i < abuffer.numberOfChannels; i++)
            channels.push(abuffer.getChannelData(i));

        while (pos < length) {
            for (i = 0; i < numOfChan; i++) {
                sample = Math.max(-1, Math.min(1, channels[i][offset]));
                sample = (0.5 + sample < 0 ? sample * 32768 : sample * 32767) | 0;
                view.setInt16(pos, sample, true);
                pos += 2;
            }
            offset++
        }
        return new Blob([view], { type: 'audio/wav' });
    }

    // --- FIM: NOVO CÓDIGO PARA DOWNLOAD ---

    // --- 4. EVENT LISTENERS ---

    fileUploader.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            const fileName = file.name.replace(/\.(mp3|wav|ogg)$/i, '');
            const parts = fileName.split(' - ');
            if (parts.length > 1) {
                songArtist.textContent = parts[0];
                songTitle.textContent = parts[1];
            } else {
                songArtist.textContent = "Artista Desconhecido";
                songTitle.textContent = fileName;
            }
            audioPlayer.src = URL.createObjectURL(file);
            audioPlayer.load();
            uploadScreen.classList.add('hidden');
            player.classList.remove('hidden');

            resizeCanvas();

            audioPlayer.addEventListener('canplaythrough', () => {
                isPlaying = false;
                togglePlayPause();
            }, {
                once: true
            });
        }
    });

    audioPlayer.addEventListener('loadedmetadata', () => {
        progressBar.max = audioPlayer.duration;
        durationEl.textContent = formatTime(audioPlayer.duration);
        setupAudioAPI();
        allSliders.forEach(updateSliderFill);
    });

    audioPlayer.addEventListener('timeupdate', () => {
        progressBar.value = audioPlayer.currentTime;
        currentTimeEl.textContent = formatTime(audioPlayer.currentTime);
        updateSliderFill(progressBar);
    });

    progressBar.addEventListener('input', () => {
        audioPlayer.currentTime = progressBar.value;
        updateSliderFill(progressBar);
    });

    playPauseBtn.addEventListener('click', togglePlayPause);

    volumeSlider.addEventListener('input', (e) => {
        audioPlayer.volume = e.target.value;
        updateSliderFill(volumeSlider);
        if (audioPlayer.volume == 0) volumeIcon.className = 'fa-solid fa-volume-xmark';
        else if (audioPlayer.volume < 0.5) volumeIcon.className = 'fa-solid fa-volume-low';
        else volumeIcon.className = 'fa-solid fa-volume-high';
    });

    speedControl.addEventListener('change', (e) => {
        audioPlayer.playbackRate = e.target.value;
    });

    bassSlider.addEventListener('input', (e) => {
        if (bassFilter) bassFilter.gain.value = e.target.value;
        updateSliderFill(bassSlider);
    });
    midsSlider.addEventListener('input', (e) => {
        if (midFilter) midFilter.gain.value = e.target.value;
        updateSliderFill(midsSlider);
    });
    trebleSlider.addEventListener('input', (e) => {
        if (trebleFilter) trebleFilter.gain.value = e.target.value;
        updateSliderFill(trebleSlider);
    });

    panningSlider.addEventListener('input', (e) => {
        if (pannerNode) pannerNode.pan.value = e.target.value;
        updateSliderFill(panningSlider);
    });

    reverbSlider.addEventListener('input', (e) => {
        if (wetGainNode && dryGainNode) {
            const reverbValue = parseFloat(e.target.value);
            wetGainNode.gain.value = reverbValue;
            dryGainNode.gain.value = 1 - (reverbValue * 0.5);
        }
        updateSliderFill(reverbSlider);
    });

    resetEqBtn.addEventListener('click', resetAllAdjustments);

    // --- INÍCIO: NOVO EVENT LISTENER PARA DOWNLOAD ---
    downloadBtn.addEventListener('click', processAndDownloadAudio);
    // --- FIM: NOVO EVENT LISTENER PARA DOWNLOAD ---


    // --- 5. ATALHOS DE TECLADO ---
    document.addEventListener('keydown', (e) => {
        if (['INPUT', 'SELECT'].includes(e.target.tagName)) return;
        switch (e.code) {
            case 'Space':
                e.preventDefault();
                togglePlayPause();
                break;
            // ... (resto dos atalhos continua igual)
        }
    });
});