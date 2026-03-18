// Student ID Card Scanning JavaScript
// Integrates with the MFU Exam System

let scanningActive = false;
let scanInterval = null;
let ocrReady = true;
let scannedData = null;
let loggedInStudentId = null; // Store the logged-in student ID for verification

const OCR_SERVER = 'http://localhost:5000/ocr';

// Check if student is logged in
function checkStudentSession() {
    try {
        const studentData = sessionStorage.getItem('student');
        if (!studentData) {
            Swal.fire({
                icon: 'warning',
                title: 'Session Expired',
                text: 'Please login first',
                confirmButtonColor: '#9B4030'
            }).then(() => {
                window.location.href = '/student-login.html';
            });
            return null;
        }
        const student = JSON.parse(studentData);
        loggedInStudentId = student.studentId; // Store for verification
        return student;
    } catch (error) {
        console.error('Error reading session:', error);
        return null;
    }
}

// Initialize camera
async function initCamera() {
    const video = document.getElementById('camera');
    const cameraSection = document.getElementById('camera-section');
    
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
        cameraSection.innerHTML = `
            <div class="flex flex-col items-center justify-center h-full bg-slate-100 text-slate-600 p-6 text-center rounded-xl">
                <i class="ti ti-camera-off text-6xl mb-4" style="color: #9B4030;"></i>
                <p class="text-lg font-semibold mb-2">Camera Access Denied</p>
                <p class="text-sm">Please allow camera permissions to scan your ID card</p>
                <button onclick="skipScan()" class="mt-4 px-6 py-2 rounded-lg text-white font-semibold" style="background-color: #9B4030;">
                    Skip Scan
                </button>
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

// Process frame with OCR
async function processFrame() {
    if (!scanningActive || !ocrReady) return;
    
    const canvas = captureFrame();
    if (!canvas) return;
    
    try {
        ocrReady = false;
        const scanningText = document.getElementById('scanning-text');
        scanningText.innerHTML = '<i class="ti ti-loader-2 animate-spin mr-1"></i>Processing...';

        // Convert canvas to base64 JPEG
        const imageData = canvas.toDataURL('image/jpeg', 0.6);

        // Send to Python OCR server
        const response = await fetch(OCR_SERVER, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ image: imageData })
        });

        const result = await response.json();
        console.log('OCR Server response:', result);

        if (result.success && result.studentId && result.studentName) {
            // VERIFY: Check if scanned ID matches logged-in ID
            if (loggedInStudentId && result.studentId !== loggedInStudentId) {
                displayIDMismatchError(result.studentId, loggedInStudentId);
                stopScanning();
            } else {
                displayResults(result.studentId, result.studentName);
                stopScanning();
            }
        } else if (result.error) {
            // Show specific error
            scanningText.innerHTML = `<i class="ti ti-alert-circle mr-1"></i>${result.error}`;
            setTimeout(() => {
                scanningText.innerHTML = '<i class="ti ti-scan mr-1"></i>Scanning...';
            }, 2000);
        } else {
            scanningText.innerHTML = '<i class="ti ti-scan mr-1"></i>Scanning...';
        }
    } catch (error) {
        console.error('Error processing frame:', error);
        // If OCR server is not available, show error
        const scanningText = document.getElementById('scanning-text');
        scanningText.innerHTML = '<i class="ti ti-alert-circle mr-1"></i>Scanner offline';
        
        // Show alert after multiple failures
        setTimeout(() => {
            Swal.fire({
                icon: 'error',
                title: 'Scanner Unavailable',
                text: 'The ID scanner service is currently offline. Please contact support.',
                confirmButtonColor: '#9B4030'
            });
        }, 1000);
        
        stopScanning();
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

// Display ID mismatch error
function displayIDMismatchError(scannedId, expectedId) {
    const cameraSection = document.getElementById('camera-section');
    const resultContainer = document.getElementById('result-container');
    
    // Hide camera properly, show error
    cameraSection.style.display = 'none';
    resultContainer.style.display = 'block';
    resultContainer.classList.remove('hidden');
    
    // Replace result container with error message
    resultContainer.innerHTML = `
        <div class="bg-white border-2 rounded-xl p-6 text-center" style="border-color: #dc2626;">
            <div class="w-16 h-16 mx-auto mb-4 rounded-full flex items-center justify-center shadow-lg" style="background-color: #dc2626;">
                <i class="ti ti-x text-white text-3xl"></i>
            </div>
            <h2 class="text-2xl font-bold mb-4" style="color: #dc2626;">ID Verification Failed</h2>
            
            <div class="bg-red-50 rounded-lg p-4 mb-4 space-y-3">
                <div class="flex justify-between items-center py-2 border-b border-red-200">
                    <span class="text-slate-600 font-semibold">Scanned ID:</span>
                    <span class="font-bold" style="color: #dc2626;">${scannedId}</span>
                </div>
                <div class="flex justify-between items-center py-2">
                    <span class="text-slate-600 font-semibold">Expected ID:</span>
                    <span class="font-bold" style="color: #16a34a;">${expectedId}</span>
                </div>
            </div>
            
            <div class="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-6">
                <p class="text-sm text-amber-900 flex items-start gap-2">
                    <i class="ti ti-alert-triangle mt-0.5 text-amber-600"></i>
                    <span><strong>Authentication Error:</strong> The scanned student ID does not match the ID you logged in with. Please ensure you are scanning YOUR OWN student ID card that matches your login credentials.</span>
                </p>
            </div>
            
            <div class="flex gap-3">
                <button onclick="returnToLogin()" class="flex-1 py-3 rounded-lg border-2 font-semibold transition hover:bg-slate-50" style="border-color: #64748b; color: #64748b;">
                    <i class="ti ti-logout"></i>
                    Logout
                </button>
                <button onclick="continueScanning()" class="flex-1 py-3 rounded-lg text-white font-semibold shadow-lg transition hover:opacity-90" style="background-color: #9B4030;">
                    <i class="ti ti-refresh"></i>
                    Scan Again
                </button>
            </div>
        </div>
    `;
    
    // Play error sound
    try {
        const audio = new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBSuBzvLZiTYIG2m98OScSgwOUKfk77RgGwU7k9n0yXkpBSh+zPLaizsIHGu+8+OZSAwNU6jl8bRgGwU8lNr1yHgoBSh+zPLaizsIHGu+8+OZSAwNU6jl8bRgGwU8lNr1yHgoBSh+zPLaizsIHGu+8+OZSAwNU6jl8bRgGwU8lNr1yHgoBSh+zPLaizsIHGu+8+OZSAwNU6jl8bRgGwU8lNr1yHgoBSh+zPLaizsIHGu+8+OZSAwNU6jl8bRgGwU8lNr1yHgoBSh+zPLaizsIHGu+8+OZSAwNU6jl8bRgGwU8lNr1yHgoBSh+zPLaizsIHGu+8+OZSAwNU6jl8bRgGwU8lNr1yHgoBSh+zPLaizsIHGu+8+OZSAwNU6jl8bRgGwU=');
        audio.play();
    } catch (e) {
        // Silently fail if audio doesn't work
    }
}

// Return to login page
function returnToLogin() {
    Swal.fire({
        icon: 'info',
        title: 'Logging Out',
        text: 'Clearing your session...',
        timer: 1000,
        showConfirmButton: false,
        confirmButtonColor: '#9B4030'
    }).then(() => {
        sessionStorage.clear();
        window.location.href = '/student-login.html';
    });
}

// Display detection results
function displayResults(studentId, studentName) {
    const cameraSection = document.getElementById('camera-section');
    const resultContainer = document.getElementById('result-container');
    const resultStudentId = document.getElementById('result-student-id');
    const resultStudentName = document.getElementById('result-student-name');
    
    // Store scanned data
    scannedData = {
        studentId: studentId,
        studentName: studentName,
        timestamp: Date.now(),
        verified: true
    };
    
    // Hide camera properly, show results
    cameraSection.style.display = 'none';
    resultContainer.style.display = 'block';
    resultContainer.classList.remove('hidden');
    
    // Update result values
    if (resultStudentId) resultStudentId.textContent = studentId || 'Not detected';
    if (resultStudentName) resultStudentName.textContent = studentName || 'Not detected';
    
    // Play success sound (optional)
    try {
        const audio = new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBSuBzvLZiTYIG2m98OScSgwOUKfk77RgGwU7k9n0yXkpBSh+zPLaizsIHGu+8+OZSAwNU6jl8bRgGwU8lNr1yHgoBSh+zPLaizsIHGu+8+OZSAwNU6jl8bRgGwU8lNr1yHgoBSh+zPLaizsIHGu+8+OZSAwNU6jl8bRgGwU8lNr1yHgoBSh+zPLaizsIHGu+8+OZSAwNU6jl8bRgGwU8lNr1yHgoBSh+zPLaizsIHGu+8+OZSAwNU6jl8bRgGwU8lNr1yHgoBSh+zPLaizsIHGu+8+OZSAwNU6jl8bRgGwU8lNr1yHgoBSh+zPLaizsIHGu+8+OZSAwNU6jl8bRgGwU8lNr1yHgoBSh+zPLaizsIHGu+8+OZSAwNU6jl8bRgGwU8lNr1yHgoBSh+zPLaizsIHGu+8+OZSAwNU6jl8bRgGwU=');
        audio.play();
    } catch (e) {
        // Silently fail if audio doesn't work
    }
}

// Continue scanning (scan again button)
function continueScanning() {
    const cameraSection = document.getElementById('camera-section');
    const resultContainer = document.getElementById('result-container');
    const scanningText = document.getElementById('scanning-text');
    
    // Reset result container to original structure
    resultContainer.innerHTML = `
        <div class="bg-white border-2 rounded-xl p-6 text-center" style="border-color: #9B4030;">
            <div class="w-16 h-16 mx-auto mb-4 rounded-full flex items-center justify-center shadow-lg" style="background-color: #9B4030;">
                <i class="ti ti-check text-white text-3xl"></i>
            </div>
            <h2 class="text-2xl font-bold mb-4" style="color: #9B4030;">Student ID Verified</h2>
            
            <div class="bg-slate-50 rounded-lg p-4 mb-6 space-y-3">
                <div class="flex justify-between items-center py-2 border-b border-slate-200">
                    <span class="text-slate-600 font-semibold">Student ID:</span>
                    <span id="result-student-id" class="font-bold" style="color: #9B4030;">-</span>
                </div>
                <div class="flex justify-between items-center py-2">
                    <span class="text-slate-600 font-semibold">Student Name:</span>
                    <span id="result-student-name" class="font-bold" style="color: #9B4030;">-</span>
                </div>
            </div>

            <div class="flex gap-3">
                <button onclick="continueScanning()" class="flex-1 py-3 rounded-lg border-2 font-semibold transition hover:bg-slate-50" style="border-color: #9B4030; color: #9B4030;">
                    <i class="ti ti-refresh"></i>
                    Scan Again
                </button>
                <button onclick="continueToDashboard()" class="flex-1 py-3 rounded-lg text-white font-semibold shadow-lg transition hover:opacity-90" style="background-color: #9B4030;">
                    <i class="ti ti-arrow-right"></i>
                    Continue
                </button>
            </div>
        </div>
    `;
    
    // Show camera with proper flex display to keep it centered, hide results
    cameraSection.style.display = '';  // Clear inline style to restore original CSS classes
    cameraSection.style.removeProperty('display');  // Ensure it uses CSS default
    resultContainer.style.display = 'none';
    resultContainer.classList.add('hidden');
    
    if (scanningText) {
        scanningText.innerHTML = '<i class="ti ti-scan mr-1"></i>Scanning...';
    }
    
    // Clear scanned data
    scannedData = null;
    
    // Restart scanning
    startScanning();
}

// Continue to dashboard
function continueToDashboard() {
    if (scannedData) {
        // Store scanned ID card info in session
        try {
            sessionStorage.setItem('idCardScan', JSON.stringify(scannedData));
        } catch (error) {
            console.error('Error storing scan data:', error);
        }
    }
    
    Swal.fire({
        icon: 'success',
        title: 'ID Card Verified',
        text: 'Redirecting to dashboard...',
        timer: 1500,
        showConfirmButton: false,
        confirmButtonColor: '#9B4030'
    }).then(() => {
        window.location.href = '/student-dashboard.html';
    });
}

// Skip scan and go directly to dashboard
function skipScan() {
    Swal.fire({
        icon: 'warning',
        title: 'Skip ID Card Verification?',
        html: `
            <p class="mb-3">For security purposes, <strong>ID verification is required</strong>.</p>
            <p class="text-sm text-slate-600 bg-amber-50 p-3 rounded border border-amber-200">
                ⚠️ Skipping ID verification may result in your exam being invalidated or flagged for review.
            </p>
        `,
        showCancelButton: true,
        confirmButtonText: 'I Understand, Skip Anyway',
        cancelButtonText: 'Go Back and Scan',
        confirmButtonColor: '#dc2626',
        cancelButtonColor: '#9B4030',
        reverseButtons: true
    }).then((result) => {
        if (result.isConfirmed) {
            // Log the skip action with timestamp
            const skipData = {
                skipped: true,
                timestamp: Date.now(),
                studentId: loggedInStudentId,
                reason: 'User chose to skip verification'
            };
            
            // Mark as skipped in session
            try {
                sessionStorage.setItem('idCardScan', JSON.stringify(skipData));
                
                // Send skip notification to server (optional)
                fetch('/api/student/log-id-skip', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(skipData)
                }).catch(err => console.warn('Failed to log skip:', err));
                
            } catch (error) {
                console.error('Error storing skip status:', error);
            }
            
            Swal.fire({
                icon: 'info',
                title: 'Verification Skipped',
                text: 'This action has been logged for security purposes.',
                timer: 2000,
                showConfirmButton: false
            }).then(() => {
                window.location.href = '/student-dashboard.html';
            });
        }
    });
}

// Initialize when page loads
window.addEventListener('DOMContentLoaded', async () => {
    const student = checkStudentSession();
    if (!student) return;
    
    // Display verification info if student is logged in
    if (loggedInStudentId) {
        const verificationInfo = document.getElementById('verification-info');
        const expectedIdDisplay = document.getElementById('expected-id-display');
        if (verificationInfo && expectedIdDisplay) {
            expectedIdDisplay.textContent = loggedInStudentId;
            verificationInfo.style.display = 'block';
        }
    }
    
    await initCamera();
});

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    stopScanning();
    const video = document.getElementById('camera');
    if (video && video.srcObject) {
        const tracks = video.srcObject.getTracks();
        tracks.forEach(track => track.stop());
    }
});
