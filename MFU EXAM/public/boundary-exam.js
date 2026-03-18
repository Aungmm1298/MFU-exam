// Boundary-Restricted Exam JavaScript
let currentCourseId = null;
let questions = [];
let currentQuestionIndex = 0;
let answers = {};
let examSettings = {};
let warningCount = 0;
let tabViolationCount = 0;
let terminated = false;
let studentId = '';
let stream = null;
let examStartTime = null;
let timerInterval = null;
let isMouseInBoundary = true;

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    await loadCourses();
    setupEventListeners();
});

async function loadCourses() {
    try {
        const response = await fetch('/api/lecturer/courses');
        if (!response.ok) {
            // If lecturer endpoint fails, try to get from database directly
            // For now, use hardcoded courseId or implement course listing endpoint
            console.log('Could not load courses from lecturer endpoint');
            return;
        }
        
        // For public access, we need a public endpoint to list available courses
        // For now, let users enter course ID manually
        const courseSelect = document.getElementById('course-select');
        courseSelect.innerHTML = '<option value="">Select a course...</option>';
        
        // Add manual course ID entry
        courseSelect.innerHTML += '<option value="1">CS101 - Introduction to Computer Science</option>';
        courseSelect.innerHTML += '<option value="2">WEB201 - Web Development Fundamentals</option>';
        
        courseSelect.addEventListener('change', () => {
            checkStartButton();
        });
    } catch (error) {
        console.error('Load courses error:', error);
        const courseSelect = document.getElementById('course-select');
        courseSelect.innerHTML = '<option value="1">CS101 - Introduction to Computer Science</option>';
        courseSelect.innerHTML += '<option value="2">WEB201 - Web Development Fundamentals</option>';
    }
}

function setupEventListeners() {
    document.getElementById('student-id').addEventListener('input', checkStartButton);
    document.getElementById('start-exam-btn').addEventListener('click', startExam);
    document.getElementById('prev-btn').addEventListener('click', () => navigateQuestion(-1));
    document.getElementById('next-btn').addEventListener('click', () => navigateQuestion(1));
    document.getElementById('submit-btn').addEventListener('click', submitExam);
    
    // Boundary restriction
    document.addEventListener('mousemove', handleMouseMove);
    
    // Tab switching detection
    document.addEventListener('visibilitychange', handleVisibilityChange);
    
    // Prevent leaving boundary
    document.addEventListener('mouseleave', handleMouseLeave);
}

function checkStartButton() {
    const courseId = document.getElementById('course-select').value;
    const studentIdInput = document.getElementById('student-id').value.trim();
    document.getElementById('start-exam-btn').disabled = !courseId || !studentIdInput;
}

async function startExam() {
    currentCourseId = document.getElementById('course-select').value;
    studentId = document.getElementById('student-id').value.trim();
    
    if (!currentCourseId || !studentId) {
        alert('Please select a course and enter your student ID');
        return;
    }
    
    try {
        // Get exam settings
        const settingsResponse = await fetch(`/api/exam/settings/${currentCourseId}`);
        if (settingsResponse.ok) {
            examSettings = await settingsResponse.json();
            document.getElementById('max-warnings').textContent = examSettings.camera_warning_count || 5;
            document.getElementById('max-tabs').textContent = examSettings.tab_switching_count || 3;
        }
        
        // Get questions
        const questionsResponse = await fetch(`/api/exam/questions/${currentCourseId}`);
        if (!questionsResponse.ok) {
            throw new Error('Failed to load questions');
        }
        
        const data = await questionsResponse.json();
        questions = data.questions;
        
        if (questions.length === 0) {
            alert('No questions available for this course');
            return;
        }
        
        document.getElementById('total-q').textContent = questions.length;
        
        // Request camera
        await startCamera();
        
        // Show exam boundary
        document.getElementById('start-screen').classList.add('hidden');
        document.getElementById('boundary-overlay').classList.remove('hidden');
        document.getElementById('exam-boundary').classList.remove('hidden');
        
        // Set course title
        const courseSelect = document.getElementById('course-select');
        const courseName = courseSelect.options[courseSelect.selectedIndex].text;
        document.getElementById('course-title').textContent = courseName;
        
        // Start timer
        examStartTime = Date.now();
        startTimer();
        
        // Show first question
        showQuestion(0);
        
        // Start proctoring
        if (examSettings.cursor_boundary === 'true') {
            enableBoundaryRestriction();
        }
        
    } catch (error) {
        console.error('Start exam error:', error);
        alert('Failed to start exam. Please try again.');
    }
}

async function startCamera() {
    try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        document.getElementById('boundary-camera').srcObject = stream;
        startFaceDetection();
    } catch (error) {
        console.error('Camera error:', error);
        alert('Camera access is required for the exam');
        throw error;
    }
}

function startTimer() {
    const duration = 15 * 60; // 15 minutes
    let timeLeft = duration;
    
    timerInterval = setInterval(() => {
        if (terminated) {
            clearInterval(timerInterval);
            return;
        }
        
        timeLeft--;
        const minutes = Math.floor(timeLeft / 60);
        const seconds = timeLeft % 60;
        document.getElementById('timer').textContent = 
            `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        
        if (timeLeft <= 0) {
            clearInterval(timerInterval);
            submitExam();
        }
    }, 1000);
}

function showQuestion(index) {
    if (index < 0 || index >= questions.length) return;
    
    currentQuestionIndex = index;
    const question = questions[index];
    
    document.getElementById('current-q').textContent = index + 1;
    
    const container = document.getElementById('question-container');
    container.innerHTML = `
        <div class="mb-6">
            <h2 class="text-2xl font-bold text-slate-800 mb-4">Question ${index + 1}</h2>
            <p class="text-lg text-slate-700 leading-relaxed mb-6">${escapeHtml(question.text)}</p>
            
            <div class="space-y-3">
                ${question.options.map((option, i) => `
                    <label class="flex items-center gap-3 rounded-lg border-2 border-slate-200 p-4 cursor-pointer transition hover:border-blue-400 hover:bg-blue-50 ${answers[question.id] === option ? 'border-blue-600 bg-blue-50' : ''}">
                        <input 
                            type="radio" 
                            name="q${index}" 
                            value="${escapeHtml(option)}"
                            ${answers[question.id] === option ? 'checked' : ''}
                            onchange="selectAnswer('${question.id}', '${escapeHtml(option)}')"
                            class="h-5 w-5 text-blue-600"
                        />
                        <span class="flex-1 text-lg">${escapeHtml(option)}</span>
                    </label>
                `).join('')}
            </div>
        </div>
    `;
    
    // Update navigation buttons
    document.getElementById('prev-btn').disabled = index === 0;
    
    if (index === questions.length - 1) {
        document.getElementById('next-btn').classList.add('hidden');
        document.getElementById('submit-btn').classList.remove('hidden');
    } else {
        document.getElementById('next-btn').classList.remove('hidden');
        document.getElementById('submit-btn').classList.add('hidden');
    }
}

function selectAnswer(questionId, answer) {
    answers[questionId] = answer;
}

function navigateQuestion(direction) {
    const newIndex = currentQuestionIndex + direction;
    if (newIndex >= 0 && newIndex < questions.length) {
        showQuestion(newIndex);
    }
}

function enableBoundaryRestriction() {
    const boundary = document.getElementById('exam-boundary');
    const overlay = document.getElementById('boundary-overlay');
    
    document.addEventListener('mousemove', (e) => {
        const rect = boundary.getBoundingClientRect();
        const isInside = (
            e.clientX >= rect.left &&
            e.clientX <= rect.right &&
            e.clientY >= rect.top &&
            e.clientY <= rect.bottom
        );
        
        if (!isInside && !isMouseInBoundary) {
            // Force cursor back into boundary
            e.preventDefault();
        }
        
        isMouseInBoundary = isInside;
        updateBoundaryStatus(isInside);
    });
    
    overlay.style.pointerEvents = 'auto';
    overlay.style.cursor = 'not-allowed';
}

function updateBoundaryStatus(isInside) {
    const statusEl = document.getElementById('boundary-status');
    if (isInside) {
        statusEl.textContent = '✓ Cursor in boundary';
        statusEl.className = 'rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700';
    } else {
        statusEl.textContent = '⚠ Cursor outside boundary!';
        statusEl.className = 'rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-700';
    }
}

function handleMouseMove(e) {
    // Mouse tracking for boundary
}

function handleMouseLeave(e) {
    if (examSettings.cursor_boundary === 'true' && !terminated) {
        // Cursor tried to leave
        updateBoundaryStatus(false);
    }
}

function handleVisibilityChange() {
    if (document.hidden && !terminated && examStartTime) {
        tabViolationCount++;
        document.getElementById('tab-count').textContent = tabViolationCount;
        
        const maxTabs = parseInt(examSettings.tab_switching_count || 3);
        if (tabViolationCount >= maxTabs) {
            terminateExam('Too many tab switches');
        }
    }
}

function startFaceDetection() {
    // Simplified face detection - check for camera visibility
    setInterval(() => {
        if (terminated || !examStartTime) return;
        
        // Random chance to simulate face detection warning (for demo)
        // In production, use actual face detection library
        if (Math.random() < 0.01) { // 1% chance per check
            warningCount++;
            document.getElementById('warning-count').textContent = warningCount;
            
            const maxWarnings = parseInt(examSettings.camera_warning_count || 5);
            if (warningCount >= maxWarnings) {
                terminateExam('Too many camera warnings');
            }
        }
    }, 2000);
}

function terminateExam(reason) {
    terminated = true;
    clearInterval(timerInterval);
    
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
    }
    
    alert(`Exam Terminated: ${reason}`);
    submitExam();
}

async function submitExam() {
    if (terminated && Object.keys(answers).length === 0) {
        showResults({ score: 0, total: questions.length, warnings: warningCount, tabViolations: tabViolationCount, terminated: true });
        return;
    }
    
    try {
        const response = await fetch(`/api/exam/submit/${currentCourseId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                studentId,
                answers,
                warnings: warningCount,
                tabViolations: tabViolationCount,
                terminated
            })
        });
        
        if (response.ok) {
            const data = await response.json();
            showResults(data.summary);
        } else {
            alert('Failed to submit exam');
        }
    } catch (error) {
        console.error('Submit error:', error);
        alert('Error submitting exam');
    }
    
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
    }
    clearInterval(timerInterval);
}

function showResults(summary) {
    document.getElementById('exam-boundary').classList.add('hidden');
    document.getElementById('boundary-overlay').classList.add('hidden');
    document.getElementById('results-screen').classList.remove('hidden');
    
    const percentage = (summary.score / summary.total * 100).toFixed(0);
    const passed = percentage >= 60;
    
    document.getElementById('results-content').innerHTML = `
        <div class="mb-6">
            <div class="mx-auto mb-4 flex h-24 w-24 items-center justify-center rounded-full ${passed ? 'bg-green-100' : 'bg-red-100'}">
                <span class="text-5xl">${passed ? '✓' : '✗'}</span>
            </div>
            <h2 class="text-3xl font-bold ${passed ? 'text-green-600' : 'text-red-600'}">${passed ? 'Passed!' : 'Failed'}</h2>
            <p class="mt-2 text-slate-600">Your exam has been ${summary.terminated ? 'terminated' : 'submitted successfully'}</p>
        </div>
        
        <div class="space-y-4 rounded-xl bg-slate-50 p-6 text-left">
            <div class="flex justify-between">
                <span class="font-semibold">Score:</span>
                <span class="text-xl font-bold ${passed ? 'text-green-600' : 'text-red-600'}">${summary.score}/${summary.total} (${percentage}%)</span>
            </div>
            <div class="flex justify-between">
                <span>Camera Warnings:</span>
                <span class="font-semibold ${summary.warnings >= parseInt(examSettings.camera_warning_count || 5) ? 'text-red-600' : 'text-slate-800'}">${summary.warnings}</span>
            </div>
            <div class="flex justify-between">
                <span>Tab Violations:</span>
                <span class="font-semibold ${summary.tabViolations >= parseInt(examSettings.tab_switching_count || 3) ? 'text-red-600' : 'text-slate-800'}">${summary.tabViolations}</span>
            </div>
            <div class="flex justify-between">
                <span>Status:</span>
                <span class="font-semibold ${summary.terminated ? 'text-red-600' : 'text-green-600'}">${summary.terminated ? 'Terminated' : 'Completed'}</span>
            </div>
        </div>
    `;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
