// Student Dashboard JavaScript

let currentStudent = null;
let testVideoStream = null;
let pendingCourseId = null;

window.addEventListener('DOMContentLoaded', async () => {
    await checkAuth();
    await loadExamHistory();
    setupCameraTestListeners();
});

async function checkAuth() {
    try {
        const cachedStudent = sessionStorage.getItem('student');
        if (cachedStudent) {
            try {
                const parsed = JSON.parse(cachedStudent);
                if (parsed?.firstName && parsed?.lastName && parsed?.studentId) {
                    document.getElementById('student-name').textContent = `${parsed.firstName} ${parsed.lastName}`;
                    document.getElementById('student-id').textContent = parsed.studentId;
                }
            } catch (parseError) {
                console.warn('Failed to parse cached student info', parseError);
                sessionStorage.removeItem('student');
            }
        }

        const response = await fetch('/api/student/me');
        if (!response.ok) {
            window.location.href = '/student-login.html';
            return;
        }
        currentStudent = await response.json();
        document.getElementById('student-name').textContent = `${currentStudent.first_name} ${currentStudent.last_name}`;
        document.getElementById('student-id').textContent = currentStudent.student_id;
        try {
            sessionStorage.setItem('student', JSON.stringify({
                studentId: currentStudent.student_id,
                firstName: currentStudent.first_name,
                lastName: currentStudent.last_name,
                email: currentStudent.email,
                timestamp: Date.now()
            }));
        } catch (storageError) {
            console.warn('Unable to refresh cached student info', storageError);
        }
    } catch (error) {
        console.error('Auth check failed:', error);
        window.location.href = '/student-login.html';
    }
}

document.getElementById('logout-btn').addEventListener('click', async () => {
    try {
        await fetch('/api/student/logout', { method: 'POST' });
        sessionStorage.removeItem('student');
        window.location.href = '/student-login.html';
    } catch (error) {
        console.error('Logout failed:', error);
        sessionStorage.removeItem('student');
        window.location.href = '/student-login.html';
    }
});

document.getElementById('course-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const courseCode = document.getElementById('course-code').value.trim();

    if (!courseCode) {
        await Swal.fire({
            icon: 'warning',
            title: 'Missing Course Code',
            text: 'Please enter a course code',
            confirmButtonColor: '#9B4030'
        });
        return;
    }

    try {
        // Check if course exists and if student has already taken the exam
        const response = await fetch(`/api/student/check-exam/${courseCode}`);
        
        if (!response.ok) {
            const error = await response.json();
            await Swal.fire({
                icon: 'error',
                title: 'Course Not Found',
                text: error.error || 'Invalid course code. Please check with your lecturer.',
                confirmButtonColor: '#9B4030'
            });
            return;
        }

        const data = await response.json();

        if (data.alreadyTaken) {
            await Swal.fire({
                icon: 'info',
                title: 'Exam Already Submitted',
                html: `
                    <p>You have already completed this exam.</p>
                    <p class="mt-2"><strong>Score:</strong> ${data.result.score}/${data.result.total_questions}</p>
                    <p><strong>Status:</strong> ${data.result.is_terminated ? 'Terminated' : 'Completed'}</p>
                `,
                confirmButtonColor: '#9B4030'
            });
            await loadExamHistory();
            return;
        }

        // Store course ID and open camera test modal
        pendingCourseId = data.courseId;
        await openCameraTest();

    } catch (error) {
        console.error('Course check error:', error);
        await Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'Unable to verify course. Please try again.',
            confirmButtonColor: '#9B4030'
        });
    }
});

async function loadExamHistory() {
    try {
        const response = await fetch('/api/student/exam-history');
        
        if (!response.ok) {
            throw new Error('Failed to load exam history');
        }

        const history = await response.json();
        const historyContainer = document.getElementById('exam-history');

        if (history.length === 0) {
            historyContainer.innerHTML = '<p class="text-center text-slate-500 py-8">No exam history yet</p>';
            return;
        }

        historyContainer.innerHTML = history.map(exam => `
            <div class="border border-slate-200 rounded-lg p-4 hover:bg-slate-50 transition">
                <div class="flex items-center justify-between">
                    <div class="flex-1">
                        <div class="flex items-center gap-2 mb-1">
                            <span class="font-semibold text-slate-800">${exam.course_code}</span>
                            <span class="text-sm text-slate-500">-</span>
                            <span class="text-sm text-slate-600">${exam.course_name}</span>
                        </div>
                        <div class="flex items-center gap-4 text-sm text-slate-600">
                            <span class="flex items-center gap-1">
                                <i class="ti ti-check-circle"></i>
                                Score: ${exam.score}/${exam.total_questions}
                            </span>
                            <span class="flex items-center gap-1">
                                <i class="ti ti-alert-triangle"></i>
                                Warnings: ${exam.camera_warnings}
                            </span>
                            <span class="flex items-center gap-1">
                                <i class="ti ti-arrow-back-up"></i>
                                Tab Switches: ${exam.tab_violations}
                            </span>
                        </div>
                    </div>
                    <div class="flex flex-col items-end gap-2">
                        <span class="rounded-full px-3 py-1 text-xs font-semibold ${exam.is_terminated ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'}">
                            ${exam.is_terminated ? 'Terminated' : 'Completed'}
                        </span>
                        <span class="text-xs text-slate-500">${new Date(exam.submitted_at).toLocaleString()}</span>
                    </div>
                </div>
            </div>
        `).join('');

    } catch (error) {
        console.error('Failed to load exam history:', error);
        document.getElementById('exam-history').innerHTML = '<p class="text-center text-red-500 py-8">Failed to load exam history</p>';
    }
}

function setupCameraTestListeners() {
    document.getElementById('close-camera-test').addEventListener('click', closeCameraTest);
    document.getElementById('cancel-exam').addEventListener('click', closeCameraTest);
    document.getElementById('proceed-exam').addEventListener('click', proceedToExam);
    document.getElementById('retry-camera').addEventListener('click', retryCameraAccess);
}

async function openCameraTest() {
    const modal = document.getElementById('camera-test-modal');
    const video = document.getElementById('test-video');
    const status = document.getElementById('camera-status');
    const proceedBtn = document.getElementById('proceed-exam');
    const retryBtn = document.getElementById('retry-camera');

    // Show modal first
    modal.classList.remove('hidden');
    
    // Reset button states
    proceedBtn.disabled = true;
    proceedBtn.classList.add('opacity-50', 'cursor-not-allowed');
    proceedBtn.classList.remove('hover:opacity-90');
    retryBtn.classList.add('hidden');
    status.innerHTML = '<p class="text-slate-500">Initializing camera...</p>';

    // Stop any existing stream before starting new one
    if (testVideoStream) {
        testVideoStream.getTracks().forEach(track => track.stop());
        testVideoStream = null;
    }
    
    // Clear video source
    if (video.srcObject) {
        video.srcObject.getTracks().forEach(track => track.stop());
        video.srcObject = null;
    }

    // Small delay to ensure cleanup is complete
    await new Promise(resolve => setTimeout(resolve, 300));

    try {
        testVideoStream = await navigator.mediaDevices.getUserMedia({ 
            video: { width: 1280, height: 720 },
            audio: false 
        });
        
        video.srcObject = testVideoStream;
        
        // Wait for video to start playing
        await new Promise(resolve => {
            video.onloadedmetadata = () => {
                video.play();
                resolve();
            };
        });
        
        status.innerHTML = '<p class="text-green-600 font-semibold flex items-center justify-center gap-2"><i class="ti ti-check"></i> Camera is working properly</p>';
        
        // Enable proceed button
        proceedBtn.disabled = false;
        proceedBtn.classList.remove('opacity-50', 'cursor-not-allowed');
        proceedBtn.classList.add('hover:opacity-90');

    } catch (error) {
        console.error('Camera access error:', error);
        console.error('Error name:', error.name);
        console.error('Error message:', error.message);
        
        // Provide specific error messages based on error type
        let errorMessage = 'Unable to access camera. Please try again.';
        
        if (error.name === 'NotReadableError') {
            errorMessage = 'Camera is in use by another application. Please close other apps using the camera and try again.';
        } else if (error.name === 'NotAllowedError') {
            errorMessage = 'Camera access denied. Please allow camera permission in your browser.';
        } else if (error.name === 'NotFoundError') {
            errorMessage = 'No camera found. Please connect a camera device.';
        }
        
        status.innerHTML = `
            <div class="text-amber-600">
                <p class="font-semibold flex items-center justify-center gap-2 mb-2">
                    <i class="ti ti-alert-circle"></i>
                    Camera Access Required
                </p>
                <div class="text-sm text-center">${errorMessage}</div>
            </div>
        `;
        
        // Show retry button
        retryBtn.classList.remove('hidden');
    }
}

function retryCameraAccess() {
    // Reset UI
    const status = document.getElementById('camera-status');
    const proceedBtn = document.getElementById('proceed-exam');
    const retryBtn = document.getElementById('retry-camera');
    
    status.innerHTML = '<p class="text-slate-500">Initializing camera...</p>';
    retryBtn.classList.add('hidden');
    proceedBtn.disabled = true;
    proceedBtn.classList.add('opacity-50', 'cursor-not-allowed');
    proceedBtn.classList.remove('hover:opacity-90');
    
    // Stop any existing stream
    if (testVideoStream) {
        testVideoStream.getTracks().forEach(track => track.stop());
        testVideoStream = null;
    }
    
    // Try to open camera again
    openCameraTest();
}

function closeCameraTest() {
    const modal = document.getElementById('camera-test-modal');
    const video = document.getElementById('test-video');
    
    // Stop camera stream
    if (testVideoStream) {
        testVideoStream.getTracks().forEach(track => track.stop());
        testVideoStream = null;
    }
    
    video.srcObject = null;
    modal.classList.add('hidden');
    pendingCourseId = null;
    
    // Reset status
    document.getElementById('camera-status').innerHTML = '<p class="text-slate-500">Initializing camera...</p>';
}

function proceedToExam() {
    if (!pendingCourseId) return;
    
    // Stop test stream before redirecting
    if (testVideoStream) {
        testVideoStream.getTracks().forEach(track => track.stop());
        testVideoStream = null;
    }
    
    // Redirect to exam page
    window.location.href = `/exam.html?courseId=${pendingCourseId}`;
}
