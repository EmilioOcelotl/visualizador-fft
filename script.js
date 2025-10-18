class FFTAnalyzer {
    constructor() {
        this.audioContext = null;
        this.analyser = null;
        this.microphone = null;
        this.dataArray = null;
        this.canvas = document.getElementById('visualizer');
        this.canvasCtx = this.canvas.getContext('2d');
        this.isRunning = false;
        
        this.fftSize = 256; // 128 bins (fftSize/2)
        this.smoothingTimeConstant = 0.8;
        
        this.initializeControls();
        this.setupCanvas();
    }

    initializeControls() {
        const binsSlider = document.getElementById('bins');
        const binsValue = document.getElementById('bins-value');
        const smoothingSlider = document.getElementById('smoothing');
        const smoothingValue = document.getElementById('smoothing-value');
        const startBtn = document.getElementById('start-btn');
        const stopBtn = document.getElementById('stop-btn');

        // Configurar valores iniciales
        const initialBins = 64;
        binsSlider.value = initialBins;
        binsValue.textContent = initialBins;

        binsSlider.addEventListener('input', (e) => {
            const targetBins = parseInt(e.target.value);
            // Encontrar la potencia de 2 más cercana
            const powerOfTwo = this.findNearestPowerOfTwo(targetBins);
            const actualBins = powerOfTwo / 2;
            
            binsValue.textContent = actualBins;
            this.setFFTSize(powerOfTwo);
        });

        smoothingSlider.addEventListener('input', (e) => {
            const smoothing = parseFloat(e.target.value);
            smoothingValue.textContent = smoothing;
            this.smoothingTimeConstant = smoothing;
            if (this.analyser) {
                this.analyser.smoothingTimeConstant = smoothing;
            }
        });

        startBtn.addEventListener('click', () => this.start());
        stopBtn.addEventListener('click', () => this.stop());
    }

    findNearestPowerOfTwo(target) {
        // Las potencias de 2 válidas para fftSize (de 32 a 32768)
        const validSizes = [32, 64, 128, 256, 512, 1024, 2048, 4096, 8192, 16384, 32768];
        
        // Convertir bins a fftSize (bins * 2)
        const targetFftSize = target * 2;
        
        // Encontrar la potencia de 2 más cercana
        let nearest = validSizes[0];
        for (let i = 0; i < validSizes.length; i++) {
            if (Math.abs(validSizes[i] - targetFftSize) < Math.abs(nearest - targetFftSize)) {
                nearest = validSizes[i];
            }
        }
        
        return nearest;
    }

    setupCanvas() {
        const resizeCanvas = () => {
            this.canvas.width = this.canvas.clientWidth;
            this.canvas.height = this.canvas.clientHeight;
        };

        resizeCanvas();
        window.addEventListener('resize', resizeCanvas);
    }

    setFFTSize(fftSize) {
        this.fftSize = fftSize;
        if (this.analyser) {
            this.analyser.fftSize = fftSize;
            this.dataArray = new Uint8Array(this.analyser.frequencyBinCount);
            this.updateStatus(`Analizando audio... (${this.analyser.frequencyBinCount} bins)`, 'success');
        }
    }

    async start() {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ 
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true
                } 
            });

            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            this.analyser = this.audioContext.createAnalyser();
            
            // Configurar analizador con el tamaño actual
            this.analyser.fftSize = this.fftSize;
            this.analyser.smoothingTimeConstant = this.smoothingTimeConstant;
            this.analyser.minDecibels = -90;
            this.analyser.maxDecibels = -10;
            
            this.dataArray = new Uint8Array(this.analyser.frequencyBinCount);

            this.microphone = this.audioContext.createMediaStreamSource(stream);
            this.microphone.connect(this.analyser);

            this.isRunning = true;
            this.updateButtons();
            this.updateStatus(`Analizando audio... (${this.analyser.frequencyBinCount} bins)`, 'success');
            this.draw();

        } catch (error) {
            console.error('Error al acceder al micrófono:', error);
            this.updateStatus('Error: No se pudo acceder al micrófono', 'error');
        }
    }

    stop() {
        this.isRunning = false;
        
        if (this.microphone) {
            this.microphone.disconnect();
            this.microphone = null;
        }
        
        if (this.audioContext) {
            this.audioContext.close();
            this.audioContext = null;
        }

        this.analyser = null;
        this.updateButtons();
        this.updateStatus('Análisis detenido', 'info');
        
        this.canvasCtx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    updateButtons() {
        document.getElementById('start-btn').disabled = this.isRunning;
        document.getElementById('stop-btn').disabled = !this.isRunning;
    }

    updateStatus(message, type) {
        const statusElement = document.getElementById('status');
        statusElement.textContent = message;
        
        statusElement.className = '';
        
        switch (type) {
            case 'success':
                statusElement.style.backgroundColor = 'rgba(76, 175, 80, 0.3)';
                break;
            case 'error':
                statusElement.style.backgroundColor = 'rgba(244, 67, 54, 0.3)';
                break;
            case 'info':
                statusElement.style.backgroundColor = 'rgba(33, 150, 243, 0.3)';
                break;
        }
    }

    draw() {
        if (!this.isRunning || !this.analyser) return;

        requestAnimationFrame(() => this.draw());

        this.analyser.getByteFrequencyData(this.dataArray);

        const width = this.canvas.width;
        const height = this.canvas.height;
        const bufferLength = this.dataArray.length;

        this.canvasCtx.clearRect(0, 0, width, height);

        const gradient = this.canvasCtx.createLinearGradient(0, 0, 0, height);
        gradient.addColorStop(0, '#ff0080');
        gradient.addColorStop(0.5, '#ff8c00');
        gradient.addColorStop(1, '#40e0d0');

        this.canvasCtx.fillStyle = 'rgba(0, 0, 0, 0.1)';
        this.canvasCtx.fillRect(0, 0, width, height);

        // Cálculo SIMPLIFICADO: cada barra ocupa todo el ancho disponible
        const barWidth = width / bufferLength;
        let x = 0;

        for (let i = 0; i < bufferLength; i++) {
            const barHeight = (this.dataArray[i] / 255) * height;

            this.canvasCtx.fillStyle = gradient;
            this.canvasCtx.fillRect(x, height - barHeight, barWidth - 1, barHeight); // -1 para pequeño espacio

            x += barWidth;
        }
    }
}

// Inicializar la aplicación
document.addEventListener('DOMContentLoaded', () => {
    new FFTAnalyzer();
});