// Question Wizard JavaScript
let currentStep = 1;
let selectedCourseId = null;
let selectedCourseName = '';
let totalQuestionCount = 5;
let currentQuestionIndex = 0;
let questionsData = [];
let wizardSettings = {
    cursor_boundary: true,
    camera_warning_count: 5,
    tab_switching_count: 3
};

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    await checkAuth();
    await loadCourses();
    updateWizardOptions();
});

async function checkAuth() {
    try {
        const response = await fetch('/api/lecturer/me');
        if (!response.ok) {
            window.location.href = 'lecturer-login.html';
        }
    } catch (error) {
        window.location.href = 'lecturer-login.html';
    }
}

async function loadCourses() {
    try {
        const response = await fetch('/api/lecturer/courses');
        const courses = await response.json();
        
        const coursesList = document.getElementById('courses-list');
        coursesList.innerHTML = '';
        
        if (courses.length === 0) {
            coursesList.innerHTML = '<p class="text-slate-500">No courses available. Please create a course first.</p>';
            return;
        }
        
        courses.forEach(course => {
            const courseCard = document.createElement('div');
            courseCard.className = 'flex items-center justify-between rounded-lg border-2 border-slate-200 p-4 cursor-pointer hover:border-blue-500 hover:bg-blue-50 transition';
            courseCard.onclick = () => selectCourse(course.id, course.course_name, course.course_code);
            
            courseCard.innerHTML = `
                <div>
                    <h3 class="font-semibold text-slate-800">${escapeHtml(course.course_code)}</h3>
                    <p class="text-sm text-slate-600">${escapeHtml(course.course_name)}</p>
                </div>
                <input type="radio" name="course-select" value="${course.id}" class="h-5 w-5 text-blue-600">
            `;
            
            coursesList.appendChild(courseCard);
        });
    } catch (error) {
        console.error('Failed to load courses:', error);
        Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'Failed to load courses',
            confirmButtonColor: '#4F46E5'
        });
    }
}

function selectCourse(courseId, courseName, courseCode) {
    selectedCourseId = courseId;
    selectedCourseName = `${courseCode} - ${courseName}`;
    
    // Update radio buttons
    const radios = document.querySelectorAll('input[name="course-select"]');
    radios.forEach(radio => {
        radio.checked = radio.value == courseId;
    });
    
    // Enable next button
    document.getElementById('step1-next').disabled = false;
}

function goToStep(step) {
    // Hide all steps
    for (let i = 1; i <= 5; i++) {
        document.getElementById(`step${i}-content`).classList.add('hidden');
        
        // Update side nav highlighting
        const navItem = document.getElementById(`step${i}-nav`);
        if (navItem) {
            const circle = navItem.querySelector('.w-8');
            const titleText = navItem.querySelector('.font-medium');
            const descText = navItem.querySelector('.text-xs');
            
            if (i === step) {
                // Active step - white background with bright text
                navItem.classList.add('bg-white', 'bg-opacity-20');
                if (circle) {
                    circle.style.backgroundColor = 'rgba(255,255,255,0.3)';
                    circle.style.color = 'rgba(255,255,255,1)';
                }
                if (titleText) {
                    titleText.style.color = 'rgba(255,255,255,1)';
                }
                if (descText) {
                    descText.style.color = 'rgba(255,255,255,0.7)';
                }
            } else if (i < step) {
                // Completed step - white text, no background
                navItem.classList.remove('bg-white', 'bg-opacity-20');
                if (circle) {
                    circle.style.backgroundColor = 'rgba(255,255,255,0.2)';
                    circle.style.color = 'rgba(255,255,255,0.9)';
                }
                if (titleText) {
                    titleText.style.color = 'rgba(255,255,255,0.9)';
                }
                if (descText) {
                    descText.style.color = 'rgba(255,255,255,0.6)';
                }
            } else {
                // Inactive step - 75% opacity white
                navItem.classList.remove('bg-white', 'bg-opacity-20');
                if (circle) {
                    circle.style.backgroundColor = 'rgba(255,255,255,0.1)';
                    circle.style.color = 'rgba(255,255,255,0.5)';
                }
                if (titleText) {
                    titleText.style.color = 'rgba(255,255,255,0.75)';
                }
                if (descText) {
                    descText.style.color = 'rgba(255,255,255,0.5)';
                }
            }
        }
    }
    
    // Show current step
    document.getElementById(`step${step}-content`).classList.remove('hidden');
    
    currentStep = step;
    
    // Load settings if going to step 2
    if (step === 2) {
        loadExistingSettings();
    }
    
    // Show review if going to step 5
    if (step === 5) {
        showReview();
    }
}

async function loadExistingSettings() {
    try {
        const response = await fetch(`/api/lecturer/settings/${selectedCourseId}`);
        if (response.ok) {
            const settings = await response.json();
            document.getElementById('wizard-cursor-boundary').checked = settings.cursor_boundary === 'true';
            document.getElementById('wizard-camera-warning-count').value = settings.camera_warning_count || 5;
            document.getElementById('wizard-tab-switching-count').value = settings.tab_switching_count || 3;
        }
    } catch (error) {
        console.error('Failed to load settings:', error);
    }
}

function startAddingQuestions() {
    // Save settings
    wizardSettings = {
        cursor_boundary: document.getElementById('wizard-cursor-boundary').checked,
        camera_warning_count: document.getElementById('wizard-camera-warning-count').value,
        tab_switching_count: document.getElementById('wizard-tab-switching-count').value
    };
    
    // Get question count
    totalQuestionCount = parseInt(document.getElementById('question-count').value);
    
    // Initialize questions array
    questionsData = new Array(totalQuestionCount);
    currentQuestionIndex = 0;
    
    // Update counters
    document.getElementById('total-questions').textContent = totalQuestionCount;
    document.getElementById('questions-total').textContent = totalQuestionCount;
    document.getElementById('questions-completed').textContent = '0';
    
    // Load first question
    loadQuestionForm(0);
    goToStep(4);
}

function loadQuestionForm(index) {
    currentQuestionIndex = index;
    document.getElementById('current-question-num').textContent = index + 1;
    
    // Clear form or load saved data
    if (questionsData[index]) {
        const q = questionsData[index];
        document.getElementById('wizard-question-type').value = q.questionType;
        document.getElementById('wizard-question-text').value = q.questionText;
        document.getElementById('wizard-question-points').value = q.points;
        
        updateWizardOptions();
        
        // Restore options and correct answers
        setTimeout(() => {
            const questionType = document.getElementById('wizard-question-type').value;
            
            if (questionType === 'multiple_choice') {
                // For multiple choice, check the checkboxes that are correct
                q.options.forEach((opt, i) => {
                    const input = document.querySelector(`input[name="option-text-${i}"]`);
                    if (input) input.value = opt;
                });
                // Check correct answers
                const correctAnswers = Array.isArray(q.correctAnswer) ? q.correctAnswer : [q.correctAnswer];
                correctAnswers.forEach(ans => {
                    const checkbox = document.querySelector(`input[type="checkbox"][value="${ans}"]`);
                    if (checkbox) checkbox.checked = true;
                });
            } else {
                // For single choice and true/false, select the correct radio
                q.options.forEach((opt, i) => {
                    const input = document.querySelector(`input[name="option-text-${i}"]`);
                    if (input) input.value = opt;
                });
                const radio = document.querySelector(`input[type="radio"][value="${q.correctAnswer}"]`);
                if (radio) radio.checked = true;
            }
        }, 50);
    } else {
        document.getElementById('question-form').reset();
        updateWizardOptions();
    }
    
    // Update buttons
    document.getElementById('prev-question-btn').disabled = index === 0;
    
    const nextBtn = document.getElementById('next-question-btn');
    if (index === totalQuestionCount - 1) {
        nextBtn.textContent = 'Save & Finalize →';
    } else {
        nextBtn.textContent = 'Save & Next Question →';
    }
    
    updateCompletedCount();
}

function updateWizardOptions() {
    const questionType = document.getElementById('wizard-question-type').value;
    const optionsList = document.getElementById('wizard-options-list');
    const addOptionBtn = document.getElementById('wizard-add-option-btn');
    const optionsContainer = document.getElementById('wizard-options-container');
    
    optionsList.innerHTML = '';
    
    if (questionType === 'true_false') {
        optionsContainer.classList.remove('hidden');
        addOptionBtn.classList.add('hidden');
        // Add True/False as radio buttons
        addWizardOption('True', 'radio');
        addWizardOption('False', 'radio');
    } else if (questionType === 'single_choice') {
        optionsContainer.classList.remove('hidden');
        addOptionBtn.classList.remove('hidden');
        // Add A, B, C, D as radio buttons
        const labels = ['A', 'B', 'C', 'D'];
        labels.forEach(label => addWizardOption('', 'radio', label));
    } else if (questionType === 'multiple_choice') {
        optionsContainer.classList.remove('hidden');
        addOptionBtn.classList.remove('hidden');
        // Add A, B, C, D as checkboxes
        const labels = ['A', 'B', 'C', 'D'];
        labels.forEach(label => addWizardOption('', 'checkbox', label));
    }
}

function addWizardOption(value = '', inputType = 'checkbox', label = '') {
    const questionType = document.getElementById('wizard-question-type').value;
    const optionsList = document.getElementById('wizard-options-list');
    const optionIndex = optionsList.children.length;
    
    // Determine the label
    let optionLabel = label;
    if (!optionLabel) {
        const labels = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
        optionLabel = labels[optionIndex] || String.fromCharCode(65 + optionIndex);
    }
    
    const optionDiv = document.createElement('div');
    optionDiv.className = 'flex items-center gap-3 rounded-lg border border-slate-200 p-3';
    
    // Label (A, B, C, D, etc.)
    const labelSpan = document.createElement('span');
    labelSpan.className = 'flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 font-bold text-blue-600';
    labelSpan.textContent = optionLabel;
    
    // Text input for option
    const input = document.createElement('input');
    input.type = 'text';
    input.name = `option-text-${optionIndex}`;
    input.value = value;
    input.className = 'wizard-option flex-1 rounded-lg border border-slate-300 px-4 py-2 focus:border-blue-500 focus:outline-none';
    input.placeholder = questionType === 'true_false' ? value : `Enter option ${optionLabel}`;
    
    if (questionType === 'true_false') {
        input.readOnly = true;
        input.classList.add('bg-slate-50');
    }
    
    // Checkbox or Radio for correct answer
    const correctInput = document.createElement('input');
    correctInput.type = inputType;
    correctInput.name = inputType === 'radio' ? 'wizard-correct-answer' : `correct-${optionIndex}`;
    correctInput.value = value || optionLabel;
    correctInput.className = 'h-5 w-5 text-blue-600 focus:ring-2 focus:ring-blue-500';
    correctInput.title = inputType === 'checkbox' ? 'Check if correct' : 'Select if correct';
    
    // Update value when input changes (for non-true/false)
    if (questionType !== 'true_false') {
        input.addEventListener('input', (e) => {
            correctInput.value = e.target.value || optionLabel;
        });
    }
    
    optionDiv.appendChild(labelSpan);
    optionDiv.appendChild(input);
    optionDiv.appendChild(correctInput);
    
    // Add delete button for user-added options (not for initial A,B,C,D or True/False)
    if (questionType !== 'true_false' && optionIndex >= 4) {
        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.textContent = '×';
        deleteBtn.className = 'rounded-lg bg-red-100 px-3 py-1 font-bold text-red-600 hover:bg-red-200';
        deleteBtn.onclick = () => optionDiv.remove();
        optionDiv.appendChild(deleteBtn);
    }
    
    optionsList.appendChild(optionDiv);
}

function saveAndNextQuestion() {
    // Validate form
    const questionText = document.getElementById('wizard-question-text').value.trim();
    const questionType = document.getElementById('wizard-question-type').value;
    
    if (!questionText) {
        Swal.fire({
            icon: 'warning',
            title: 'Missing Information',
            text: 'Please enter the question text',
            confirmButtonColor: '#4F46E5'
        });
        return;
    }
    
    // Get options from text inputs
    const optionInputs = document.querySelectorAll('.wizard-option');
    const options = Array.from(optionInputs).map(input => input.value.trim()).filter(val => val);
    
    if (options.length < 2) {
        Swal.fire({
            icon: 'warning',
            title: 'Missing Options',
            text: 'Please fill in at least 2 options',
            confirmButtonColor: '#4F46E5'
        });
        return;
    }
    
    // Get correct answer(s)
    let correctAnswer;
    
    if (questionType === 'multiple_choice') {
        // For multiple choice, get all checked checkboxes
        const checkedBoxes = document.querySelectorAll('input[type="checkbox"]:checked');
        if (checkedBoxes.length === 0) {
            Swal.fire({
                icon: 'warning',
                title: 'No Correct Answer',
                text: 'Please check at least one correct answer',
                confirmButtonColor: '#4F46E5'
            });
            return;
        }
        correctAnswer = Array.from(checkedBoxes).map(cb => cb.value);
    } else {
        // For single choice and true/false, get selected radio
        const selectedRadio = document.querySelector('input[name="wizard-correct-answer"]:checked');
        if (!selectedRadio) {
            Swal.fire({
                icon: 'warning',
                title: 'No Correct Answer',
                text: 'Please select the correct answer',
                confirmButtonColor: '#4F46E5'
            });
            return;
        }
        correctAnswer = selectedRadio.value;
    }
    
    // Save question data
    questionsData[currentQuestionIndex] = {
        questionType: questionType,
        questionText: questionText,
        options: options,
        correctAnswer: correctAnswer,
        points: parseInt(document.getElementById('wizard-question-points').value)
    };
    
    // Go to next question or finalize
    if (currentQuestionIndex < totalQuestionCount - 1) {
        loadQuestionForm(currentQuestionIndex + 1);
    } else {
        goToStep(5);
    }
}

function previousQuestion() {
    if (currentQuestionIndex > 0) {
        loadQuestionForm(currentQuestionIndex - 1);
    }
}

function updateCompletedCount() {
    const completed = questionsData.filter(q => q !== undefined).length;
    document.getElementById('questions-completed').textContent = completed;
}

function showReview() {
    // Show course
    document.getElementById('review-course').textContent = selectedCourseName;
    
    // Show settings
    document.getElementById('review-boundary').textContent = wizardSettings.cursor_boundary ? 'Enabled' : 'Disabled';
    document.getElementById('review-warnings').textContent = wizardSettings.camera_warning_count;
    document.getElementById('review-tabs').textContent = wizardSettings.tab_switching_count;
    
    // Show questions
    const reviewQuestions = document.getElementById('review-questions');
    reviewQuestions.innerHTML = '';
    
    questionsData.forEach((q, index) => {
        const correctAnswerDisplay = Array.isArray(q.correctAnswer) 
            ? q.correctAnswer.join(', ') 
            : q.correctAnswer;
            
        const questionDiv = document.createElement('div');
        questionDiv.className = 'text-sm text-slate-600 border-b border-slate-100 pb-2';
        questionDiv.innerHTML = `
            <div><strong>Q${index + 1}:</strong> ${escapeHtml(q.questionText)}</div>
            <div class="ml-4 mt-1 text-xs">
                <span class="text-slate-400">Type: ${q.questionType.replace('_', ' ')}</span> | 
                <span class="text-green-600">✓ Correct: ${escapeHtml(correctAnswerDisplay)}</span> | 
                <span class="text-slate-400">${q.points} pts</span>
            </div>
        `;
        reviewQuestions.appendChild(questionDiv);
    });
}

async function submitAllQuestions() {
    try {
        // Show loading
        Swal.fire({
            title: 'Submitting...',
            text: 'Please wait while we save your exam',
            allowOutsideClick: false,
            didOpen: () => {
                Swal.showLoading();
            }
        });
        
        // 1. Save settings
        const settingsResponse = await fetch(`/api/lecturer/settings/${selectedCourseId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                cursor_boundary: wizardSettings.cursor_boundary.toString(),
                camera_warning_count: wizardSettings.camera_warning_count.toString(),
                tab_switching_count: wizardSettings.tab_switching_count.toString()
            })
        });
        
        if (!settingsResponse.ok) {
            throw new Error('Failed to save settings');
        }
        
        // 2. Save all questions
        for (const question of questionsData) {
            // Convert correctAnswer to string if it's an array (for multiple_choice)
            const correctAnswerValue = Array.isArray(question.correctAnswer) 
                ? JSON.stringify(question.correctAnswer) 
                : question.correctAnswer;
            
            const questionResponse = await fetch(`/api/lecturer/questions/${selectedCourseId}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    questionType: question.questionType,
                    questionText: question.questionText,
                    options: question.options,
                    correctAnswer: correctAnswerValue,
                    points: question.points
                })
            });
            
            if (!questionResponse.ok) {
                throw new Error('Failed to save question');
            }
        }
        
        // Success
        await Swal.fire({
            icon: 'success',
            title: 'Success!',
            text: `${questionsData.length} questions and settings saved successfully!`,
            confirmButtonColor: '#4F46E5'
        });
        
        // Redirect to dashboard
        window.location.href = 'lecturer-dashboard.html';
        
    } catch (error) {
        console.error('Submit error:', error);
        Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'Failed to save exam. Please try again.',
            confirmButtonColor: '#4F46E5'
        });
    }
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
