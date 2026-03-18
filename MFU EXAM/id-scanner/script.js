let scanningActive = false;
let scanInterval = null;
let ocrReady = true;
let expectedStudentId = null; // Student ID from login session

const OCR_SERVER = 'http://localhost:5000/ocr';

// Get expected student ID from URL parameter or session
function getExpectedStudentId() {
    const urlParams = new URLSearchParams(window.location.search);
    const studentId = urlParams.get('studentId') || sessionStorage.getItem('studentId');
    return studentId;
}

// Initialize camera
async function initCamera() {
    const video = document.getElementById('camera');
    
    try {
        // Request camera access
        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                facingMode: 'environment', // Use back camera on mobile devices
                width: { ideal: 1280 },
                height: { ideal: 720 }
            }
        });
        
        video.srcObject = stream;
        console.log('Camera initialized successfully');
        
        // Wait for video to be ready then start scanning
        video.addEventListener('loadeddata', () => {
            startScanning();
        });
        
    } catch (error) {
        console.error('Error accessing camera:', error);
        
        // Show error message to user
        const cameraContainer = document.querySelector('.camera-container');
        cameraContainer.innerHTML = `
            <div style="display: flex; flex-direction: column; justify-content: center; align-items: center; height: 100%; background: #e0e0e0; color: #666; padding: 20px; text-align: center;">
                <svg width="60" height="60" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
                    <circle cx="12" cy="13" r="4"></circle>
                    <line x1="1" y1="1" x2="23" y2="23"></line>
                </svg>
                <p style="margin-top: 15px; font-size: 14px;">Camera access denied or not available</p>
                <p style="margin-top: 5px; font-size: 12px;">Please allow camera permissions to scan your ID</p>
            </div>
        `;
    }
}

// Capture frame from video
function captureFrame() {
    const video = document.getElementById('camera');
    const canvas = document.getElementById('canvas');
    const context = canvas.getContext('2d');
    
    if (video.readyState === video.HAVE_ENOUGH_DATA) {
        // Set canvas dimensions to match video
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        
        // Draw current video frame to canvas
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        
        return canvas;
    }
    return null;
}

// Process frame — send to Python EasyOCR backend
async function processFrame() {
    if (!scanningActive || !ocrReady) return;
    
    const canvas = captureFrame();
    if (!canvas) return;
    
    try {
        ocrReady = false; // prevent overlapping requests
        const scanningText = document.getElementById('scanningText');
        scanningText.textContent = 'Processing...';

        // Convert canvas to base64 JPEG
        const imageData = canvas.toDataURL('image/jpeg', 0.6);

        // Send to Python server
        const response = await fetch(OCR_SERVER, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ image: imageData })
        });

        const result = await response.json();
        console.log('Server response:', result);

        if (result.success && result.studentId && result.studentName) {
            // Verify if scanned ID matches logged-in student ID
            if (expectedStudentId && result.studentId !== expectedStudentId) {
                displayError(result.studentId, expectedStudentId);
                stopScanning();
            } else {
                displayResults(result.studentId, result.studentName);
                stopScanning();
            }
        } else if (result.error) {
            // Show specific error message
            scanningText.textContent = result.error;
            setTimeout(() => {
                scanningText.textContent = 'Scanning...';
            }, 2000);
        } else {
            scanningText.textContent = 'Scanning...';
        }
    } catch (error) {
        console.error('Error processing frame:', error);
        document.getElementById('scanningText').textContent = 'Scanning...';
    } finally {
        ocrReady = true;
    }
}

// Start continuous scanning
function startScanning() {
    if (scanningActive) return;
    
    scanningActive = true;
    console.log('Started scanning');
    
    // Scan every 3 seconds
    scanInterval = setInterval(processFrame, 3000);
}

// Stop scanning
function stopScanning() {
    scanningActive = false;
    if (scanInterval) {
        clearInterval(scanInterval);
        scanInterval = null;
    }
    console.log('Stopped scanning');
}

// Display error when IDs don't match
function displayError(scannedId, expectedId) {
    const cameraContainer = document.querySelector('.camera-container');
    const resultContainer = document.getElementById('resultContainer');
    
    // Hide camera, show error
    cameraContainer.style.display = 'none';
    resultContainer.style.display = 'block';
    resultContainer.innerHTML = `
        <div class="result-card" style="border: 2px solid #f44336;">
            <div class="error-icon" style="color: #f44336; font-size: 48px; font-weight: bold;">✗</div>
            <h2 style="color: #f44336;">ID Mismatch</h2>
            <div class="result-info">
                <div class="info-row">
                    <span class="label">Scanned ID:</span>
                    <span class="value" style="color: #f44336;">${scannedId}</span>
                </div>
                <div class="info-row">
                    <span class="label">Expected ID:</span>
                    <span class="value" style="color: #4CAF50;">${expectedId}</span>
                </div>
                <p style="margin-top: 20px; color: #666; font-size: 14px;">
                    The scanned ID does not match your login. Please scan the correct student ID card.
                </p>
            </div>
            <button class="btn-continue" onclick="continueScanning()" style="background: #f44336;">Scan Again</button>
        </div>
    `;
}

// Display detection results
function displayResults(studentId, studentName) {
    const cameraContainer = document.querySelector('.camera-container');
    const resultContainer = document.getElementById('resultContainer');
    const studentIdElement = document.getElementById('studentId');
    const studentNameElement = document.getElementById('studentName');
    
    // Hide camera, show results
    cameraContainer.style.display = 'none';
    resultContainer.style.display = 'block';
    
    // Update result values
    studentIdElement.textContent = studentId || 'Not detected';
    studentNameElement.textContent = studentName || 'Not detected';
    
    // Update scanning text
    const scanningText = document.getElementById('scanningText');
    scanningText.textContent = 'Student ID Verified ✓';
}

// Continue scanning (scan again button)
function continueScanning() {
    const cameraContainer = document.querySelector('.camera-container');
    const resultContainer = document.getElementById('resultContainer');
    const scanningText = document.getElementById('scanningText');
    
    // Reset result container HTML to original structure
    resultContainer.innerHTML = `
        <div class="result-card">
            <div class="success-icon">✓</div>
            <h2>Student ID Found</h2>
            <div class="result-info">
                <div class="info-row">
                    <span class="label">Student ID:</span>
                    <span class="value" id="studentId">-</span>
                </div>
                <div class="info-row">
                    <span class="label">Student Name:</span>
                    <span class="value" id="studentName">-</span>
                </div>
            </div>
            <button class="btn-continue" onclick="continueScanning()">Scan Again</button>
        </div>
    `;
    
    // Show camera, hide results
    cameraContainer.style.display = 'block';
    resultContainer.style.display = 'none';
    scanningText.textContent = 'Scanning...';
    
    // Restart scanning
    startScanning();
}

// Initialize when page loads
window.addEventListener('DOMContentLoaded', async () => {
    // Get expected student ID from URL or session
    expectedStudentId = getExpectedStudentId();
    if (expectedStudentId) {
        console.log('Verification mode: Expected Student ID =', expectedStudentId);
        // Show verification info
        const verificationInfo = document.getElementById('verificationInfo');
        const expectedIdDisplay = document.getElementById('expectedIdDisplay');
        if (verificationInfo && expectedIdDisplay) {
            expectedIdDisplay.textContent = expectedStudentId;
            verificationInfo.style.display = 'block';
        }
    } else {
        console.log('Standalone mode: No verification required');
    }
    await initCamera();
});
