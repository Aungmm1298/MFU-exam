// Lecturer Dashboard JavaScript with Course Management

let currentLecturer = null;
let courses = [];
let questions = [];
let selectedCourseId = null;

// Check authentication on load
window.addEventListener('DOMContentLoaded', async () => {
    await checkAuth();
    await loadCourses();
    setupEventListeners();
});

async function checkAuth() {
    try {
        const response = await fetch('/api/lecturer/me');
        if (!response.ok) {
            window.location.href = '/lecturer-login.html';
            return;
        }
        currentLecturer = await response.json();
        document.getElementById('lecturer-name').textContent = currentLecturer.name;
    } catch (error) {
        console.error('Auth check failed:', error);
        window.location.href = '/lecturer-login.html';
    }
}

function setupEventListeners() {
    // Side nav switching
    document.querySelectorAll('.nav-item').forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Logout
    document.getElementById('logout-btn').addEventListener('click', logout);

    // Course management
    document.getElementById('add-course-btn').addEventListener('click', showCourseForm);
    document.getElementById('cancel-course-btn').addEventListener('click', hideCourseForm);
    document.getElementById('course-form').addEventListener('submit', saveCourse);

    // Settings form
    document.getElementById('settings-form').addEventListener('submit', saveSettings);
    document.getElementById('settings-course-filter').addEventListener('change', handleSettingsCourseChange);

    // Question management
    document.getElementById('add-question-btn').addEventListener('click', showQuestionForm);
    document.getElementById('cancel-question-btn').addEventListener('click', hideQuestionForm);
    document.getElementById('question-form').addEventListener('submit', saveQuestion);
    document.getElementById('question-type').addEventListener('change', updateOptionsForQuestionType);
    document.getElementById('add-option-btn').addEventListener('click', addOption);

    // Results filters
    document.getElementById('results-course-filter').addEventListener('change', handleResultsFilters);
    document.getElementById('results-name-filter').addEventListener('input', handleResultsFilters);
    
    // Export CSV button
    document.getElementById('export-csv-btn').addEventListener('click', exportResultsToCSV);
}

function switchTab(tabName) {
    // Handle monitoring tab - redirect to monitoring page
    if (tabName === 'monitoring') {
        window.location.href = '/student-monitoring.html';
        return;
    }

    // Update active nav item
    document.querySelectorAll('.nav-item').forEach(btn => {
        btn.classList.remove('active');
        btn.classList.add('text-opacity-70');
        btn.classList.remove('bg-white', 'bg-opacity-20');
    });
    const activeBtn = document.querySelector(`[data-tab="${tabName}"]`);
    activeBtn.classList.add('active');
    activeBtn.classList.remove('text-opacity-70');
    activeBtn.classList.add('bg-white', 'bg-opacity-20');

    // Show active content
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.add('hidden');
    });
    document.getElementById(`${tabName}-tab`).classList.remove('hidden');

    // Load data for the tab
    if (tabName === 'questions' && selectedCourseId) {
        loadQuestions(selectedCourseId);
    } else if (tabName === 'results') {
        loadResults();
    }
}

// ========== COURSE MANAGEMENT ==========

async function loadCourses() {
    try {
        const response = await fetch('/api/lecturer/courses');
        if (response.ok) {
            courses = await response.json();
            displayCourses();
            populateCourseFilters();
            if (courses.length > 0 && !selectedCourseId) {
                selectCourse(courses[0].id);
            }
        }
    } catch (error) {
        console.error('Failed to load courses:', error);
    }
}

function populateCourseFilters() {
    // Settings filter
    const settingsFilter = document.getElementById('settings-course-filter');
    settingsFilter.innerHTML = '<option value="">-- Choose a course --</option>' +
        courses.map(c => `<option value="${c.id}">${escapeHtml(c.course_code)} - ${escapeHtml(c.course_name)}</option>`).join('');
    
    // Results filter
    const resultsFilter = document.getElementById('results-course-filter');
    resultsFilter.innerHTML = '<option value="">All Courses</option>' +
        courses.map(c => `<option value="${c.id}">${escapeHtml(c.course_code)} - ${escapeHtml(c.course_name)}</option>`).join('');
}

function displayCourses() {
    const coursesList = document.getElementById('courses-list');
    
    if (courses.length === 0) {
        coursesList.innerHTML = '<div class="rounded-lg bg-white p-8 text-center text-slate-500 shadow">No courses yet. Click "Add Course" to create one.</div>';
        return;
    }
    
    coursesList.innerHTML = courses.map(c => `
        <div class="rounded-lg bg-white p-6 shadow-lg ${selectedCourseId === c.id ? 'ring-2 ring-blue-600' : ''}" onclick="selectCourse(${c.id})">
            <div class="flex items-start justify-between">
                <div class="flex-1 cursor-pointer">
                    <div class="mb-2 flex items-center gap-2">
                        <span class="rounded-full bg-blue-100 px-3 py-1 text-sm font-semibold text-blue-600">
                            ${escapeHtml(c.course_code)}
                        </span>
                        ${selectedCourseId === c.id ? '<span class="text-xs text-blue-600">● Selected</span>' : ''}
                    </div>
                    <h3 class="text-lg font-semibold text-slate-800">${escapeHtml(c.course_name)}</h3>
                    <p class="mt-1 text-sm text-slate-500">Created: ${new Date(c.created_at).toLocaleDateString()}</p>
                </div>
                <div class="flex gap-2">
                    <button onclick="event.stopPropagation(); deleteCourse(${c.id})" class="rounded-lg bg-red-100 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-200">
                        Delete
                    </button>
                </div>
            </div>
        </div>
    `).join('');
}

function selectCourse(courseId) {
    selectedCourseId = courseId;
    document.getElementById('selected-course-id').value = courseId;
    displayCourses(); // Refresh to show selection
}

function showCourseForm() {
    document.getElementById('course-form-container').classList.remove('hidden');
    document.getElementById('course-form').reset();
}

function hideCourseForm() {
    document.getElementById('course-form-container').classList.add('hidden');
}

async function saveCourse(e) {
    e.preventDefault();
    
    const courseCode = document.getElementById('course-code').value;
    const courseName = document.getElementById('course-name').value;
    
    try {
        const response = await fetch('/api/lecturer/courses', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ courseCode, courseName })
        });

        if (response.ok) {
            await Swal.fire({
                icon: 'success',
                title: 'Success!',
                text: 'Course created successfully!',
                confirmButtonColor: '#9B4030'
            });
            hideCourseForm();
            await loadCourses();
        } else {
            const error = await response.json();
            await Swal.fire({
                icon: 'error',
                title: 'Error',
                text: error.error || 'Failed to create course',
                confirmButtonColor: '#9B4030'
            });
        }
    } catch (error) {
        console.error('Failed to save course:', error);
        await Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'Error saving course. Please try again.',
            confirmButtonColor: '#9B4030'
        });
    }
}

async function deleteCourse(courseId) {
    const result = await Swal.fire({
        title: 'Are you sure?',
        text: 'This will delete all questions and results for this course.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#EF4444',
        cancelButtonColor: '#6B7280',
        confirmButtonText: 'Yes, delete it!'
    });
    
    if (!result.isConfirmed) {
        return;
    }
    
    try {
        const response = await fetch(`/api/lecturer/courses/${courseId}`, {
            method: 'DELETE'
        });
        
        if (response.ok) {
            await Swal.fire({
                icon: 'success',
                title: 'Deleted!',
                text: 'Course deleted successfully!',
                confirmButtonColor: '#9B4030'
            });
            if (selectedCourseId === courseId) {
                selectedCourseId = null;
            }
            await loadCourses();
        } else {
            await Swal.fire({
                icon: 'error',
                title: 'Error',
                text: 'Failed to delete course',
                confirmButtonColor: '#9B4030'
            });
        }
    } catch (error) {
        console.error('Failed to delete course:', error);
        await Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'Error deleting course',
            confirmButtonColor: '#9B4030'
        });
    }
}

// ========== SETTINGS MANAGEMENT ==========

function handleSettingsCourseChange(e) {
    const courseId = e.target.value;
    if (courseId) {
        selectedCourseId = parseInt(courseId);
        loadSettings(selectedCourseId);
    }
}

async function loadSettings(courseId) {
    try {
        const response = await fetch(`/api/lecturer/settings/${courseId}`);
        if (response.ok) {
            const settings = await response.json();
            document.getElementById('cursor-boundary').checked = settings.cursor_boundary === 'true';
            document.getElementById('camera-warning-count').value = settings.camera_warning_count || 5;
            document.getElementById('tab-switching-count').value = settings.tab_switching_count || 3;
        }
    } catch (error) {
        console.error('Failed to load settings:', error);
    }
}

async function saveSettings(e) {
    e.preventDefault();
    
    const courseId = document.getElementById('settings-course-filter').value;
    if (!courseId) {
        await Swal.fire({
            icon: 'warning',
            title: 'No Course Selected',
            text: 'Please select a course from the dropdown',
            confirmButtonColor: '#9B4030'
        });
        return;
    }
    
    const settings = {
        cursor_boundary: document.getElementById('cursor-boundary').checked.toString(),
        camera_warning_count: document.getElementById('camera-warning-count').value,
        tab_switching_count: document.getElementById('tab-switching-count').value
    };

    try {
        const response = await fetch(`/api/lecturer/settings/${courseId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(settings)
        });

        if (response.ok) {
            await Swal.fire({
                icon: 'success',
                title: 'Success!',
                text: 'Settings saved successfully!',
                confirmButtonColor: '#9B4030'
            });
        } else {
            await Swal.fire({
                icon: 'error',
                title: 'Error',
                text: 'Failed to save settings',
                confirmButtonColor: '#9B4030'
            });
        }
    } catch (error) {
        console.error('Failed to save settings:', error);
        await Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'Error saving settings',
            confirmButtonColor: '#9B4030'
        });
    }
}

// ========== QUESTION MANAGEMENT ==========

function showQuestionForm() {
    if (!selectedCourseId) {
        Swal.fire({
            icon: 'warning',
            title: 'No Course Selected',
            text: 'Please select a course first',
            confirmButtonColor: '#9B4030'
        });
        return;
    }
    document.getElementById('question-form-container').classList.remove('hidden');
    document.getElementById('question-form').reset();
    updateOptionsForQuestionType();
}

function hideQuestionForm() {
    document.getElementById('question-form-container').classList.add('hidden');
}

function updateOptionsForQuestionType() {
    const questionType = document.getElementById('question-type').value;
    const optionsList = document.getElementById('options-list');
    const addOptionBtn = document.getElementById('add-option-btn');
    
    optionsList.innerHTML = '';
    
    if (questionType === 'true_false') {
        addOptionBtn.classList.add('hidden');
        addOption('True');
        addOption('False');
        document.getElementById('options-container').classList.remove('hidden');
    } else if (questionType === 'multiple_choice' || questionType === 'single_choice') {
        addOptionBtn.classList.remove('hidden');
        document.getElementById('options-container').classList.remove('hidden');
        for (let i = 0; i < 4; i++) {
            addOption();
        }
    }
}

function addOption(defaultValue = '') {
    const optionsList = document.getElementById('options-list');
    const optionIndex = optionsList.children.length;
    
    const optionDiv = document.createElement('div');
    optionDiv.className = 'flex gap-2';
    optionDiv.innerHTML = `
        <input 
            type="text" 
            class="option-input flex-1 rounded-lg border border-slate-300 px-4 py-2 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
            placeholder="Option ${optionIndex + 1}"
            value="${defaultValue}"
            ${defaultValue ? 'readonly' : ''}
        />
        ${!defaultValue ? '<button type="button" class="remove-option-btn rounded-lg bg-red-100 px-3 text-red-600 hover:bg-red-200">×</button>' : ''}
    `;
    
    const removeBtn = optionDiv.querySelector('.remove-option-btn');
    if (removeBtn) {
        removeBtn.addEventListener('click', () => optionDiv.remove());
    }
    
    optionsList.appendChild(optionDiv);
}

async function saveQuestion(e) {
    e.preventDefault();
    
    if (!selectedCourseId) {
        await Swal.fire({
            icon: 'warning',
            title: 'No Course Selected',
            text: 'Please select a course first',
            confirmButtonColor: '#9B4030'
        });
        return;
    }
    
    const questionType = document.getElementById('question-type').value;
    const questionText = document.getElementById('question-text').value;
    const correctAnswer = document.getElementById('correct-answer').value;
    const points = document.getElementById('question-points').value;
    
    const optionInputs = document.querySelectorAll('.option-input');
    const options = Array.from(optionInputs).map(input => input.value).filter(v => v.trim());
    
    const questionData = {
        questionType,
        questionText,
        options,
        correctAnswer,
        points
    };

    try {
        const response = await fetch(`/api/lecturer/questions/${selectedCourseId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(questionData)
        });

        if (response.ok) {
            await Swal.fire({
                icon: 'success',
                title: 'Success!',
                text: 'Question saved successfully!',
                confirmButtonColor: '#9B4030'
            });
            hideQuestionForm();
            loadQuestions(selectedCourseId);
        } else {
            const error = await response.json();
            await Swal.fire({
                icon: 'error',
                title: 'Error',
                text: error.error || 'Failed to save question',
                confirmButtonColor: '#9B4030'
            });
        }
    } catch (error) {
        console.error('Failed to save question:', error);
        await Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'Error saving question',
            confirmButtonColor: '#9B4030'
        });
    }
}

async function loadQuestions(courseId) {
    try {
        const response = await fetch(`/api/lecturer/questions/${courseId}`);
        if (response.ok) {
            questions = await response.json();
            displayQuestions();
        }
    } catch (error) {
        console.error('Failed to load questions:', error);
    }
}

function displayQuestions() {
    const questionsList = document.getElementById('questions-list');
    
    if (questions.length === 0) {
        questionsList.innerHTML = '<div class="rounded-lg bg-white p-8 text-center text-slate-500 shadow">No questions yet. Click "Add Question" to create one.</div>';
        return;
    }
    
    questionsList.innerHTML = questions.map(q => `
        <div class="rounded-lg bg-white p-6 shadow-lg">
            <div class="flex items-start justify-between">
                <div class="flex-1">
                    <div class="mb-2 flex items-center gap-2">
                        <span class="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-600">
                            ${q.question_type.replace('_', ' ').toUpperCase()}
                        </span>
                        <span class="text-sm text-slate-500">${q.points} point${q.points > 1 ? 's' : ''}</span>
                    </div>
                    <p class="mb-3 text-lg font-medium text-slate-800">${escapeHtml(q.question_text)}</p>
                    ${q.options ? `
                        <ul class="mb-2 space-y-1">
                            ${JSON.parse(q.options).map(opt => `
                                <li class="text-sm text-slate-600 ${opt === q.correct_answer ? 'font-semibold text-green-600' : ''}">
                                    ${opt === q.correct_answer ? '✓ ' : '• '}${escapeHtml(opt)}
                                </li>
                            `).join('')}
                        </ul>
                    ` : ''}
                    <p class="text-sm text-slate-500">Correct Answer: <span class="font-semibold text-green-600">${escapeHtml(q.correct_answer)}</span></p>
                </div>
                <button onclick="deleteQuestion(${q.id})" class="rounded-lg bg-red-100 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-200">
                    Delete
                </button>
            </div>
        </div>
    `).join('');
}

async function deleteQuestion(questionId) {
    const result = await Swal.fire({
        title: 'Are you sure?',
        text: 'Do you want to delete this question?',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#EF4444',
        cancelButtonColor: '#6B7280',
        confirmButtonText: 'Yes, delete it!'
    });
    
    if (!result.isConfirmed) {
        return;
    }
    
    try {
        const response = await fetch(`/api/lecturer/questions/${selectedCourseId}/${questionId}`, {
            method: 'DELETE'
        });
        
        if (response.ok) {
            await Swal.fire({
                icon: 'success',
                title: 'Deleted!',
                text: 'Question deleted successfully!',
                confirmButtonColor: '#9B4030'
            });
            loadQuestions(selectedCourseId);
        } else {
            await Swal.fire({
                icon: 'error',
                title: 'Error',
                text: 'Failed to delete question',
                confirmButtonColor: '#9B4030'
            });
        }
    } catch (error) {
        console.error('Failed to delete question:', error);
        await Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'Error deleting question',
            confirmButtonColor: '#9B4030'
        });
    }
}

// ========== RESULTS MANAGEMENT ==========

let allResults = [];

async function loadResults() {
    try {
        const response = await fetch(`/api/lecturer/results/all`);
        if (response.ok) {
            allResults = await response.json();
            displayResults(allResults);
        } else {
            console.error('Failed to load results - response not OK:', response.status);
            document.getElementById('results-tbody').innerHTML = '<tr><td colspan="9" class="px-6 py-4 text-center text-red-600">Failed to load exam results</td></tr>';
        }
    } catch (error) {
        console.error('Failed to load results:', error);
        document.getElementById('results-tbody').innerHTML = '<tr><td colspan="9" class="px-6 py-4 text-center text-red-600">Error loading exam results</td></tr>';
    }
}

function handleResultsFilters() {
    const courseFilter = document.getElementById('results-course-filter').value;
    const nameFilter = document.getElementById('results-name-filter').value.toLowerCase().trim();
    
    let filtered = allResults;
    
    // Filter by course
    if (courseFilter) {
        filtered = filtered.filter(r => r.course_id == courseFilter);
    }
    
    // Filter by name
    if (nameFilter) {
        filtered = filtered.filter(r => {
            const firstName = (r.first_name || '').toLowerCase();
            const lastName = (r.last_name || '').toLowerCase();
            const fullName = `${firstName} ${lastName}`;
            return firstName.includes(nameFilter) || lastName.includes(nameFilter) || fullName.includes(nameFilter);
        });
    }
    
    displayResults(filtered);
}

function displayResults(results) {
    const tbody = document.getElementById('results-tbody');
    
    if (results.length === 0) {
        tbody.innerHTML = '<tr><td colspan="9" class="px-6 py-4 text-center text-slate-500">No exam submissions yet</td></tr>';
        return;
    }
    
    tbody.innerHTML = results.map(r => {
        const studentName = r.first_name && r.last_name ? `${r.first_name} ${r.last_name}` : 'N/A';
        const courseName = courses.find(c => c.id == r.course_id)?.course_code || 'Unknown';
        const folderLink = r.folder_path ? `<a href="/folder-viewer.html?folder=${encodeURIComponent(r.folder_path)}" target="_blank" class="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800"><i class="ti ti-folder"></i><span>View Files</span></a>` : '<span class="text-slate-400">N/A</span>';
        
        return `
        <tr>
            <td class="px-6 py-4 text-sm text-slate-900">${r.student_id || 'Anonymous'}</td>
            <td class="px-6 py-4 text-sm text-slate-900">${studentName}</td>
            <td class="px-6 py-4 text-sm text-slate-900">${courseName}</td>
            <td class="px-6 py-4 text-sm text-slate-900">${r.score}/${r.total_questions}</td>
            <td class="px-6 py-4 text-sm text-slate-900">${r.camera_warnings}</td>
            <td class="px-6 py-4 text-sm text-slate-900">${r.tab_violations}</td>
            <td class="px-6 py-4 text-sm">
                <span class="rounded-full px-2 py-1 text-xs font-semibold ${r.terminated ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'}">
                    ${r.terminated ? 'Terminated' : 'Completed'}
                </span>
            </td>
            <td class="px-6 py-4 text-sm">${folderLink}</td>
            <td class="px-6 py-4 text-sm text-slate-500">${new Date(r.submitted_at).toLocaleString()}</td>
        </tr>
        `;
    }).join('');
}

// ========== UTILITIES ==========

async function logout() {
    try {
        await fetch('/api/lecturer/logout', { method: 'POST' });
        window.location.href = '/lecturer-login.html';
    } catch (error) {
        console.error('Logout failed:', error);
        window.location.href = '/lecturer-login.html';
    }
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function exportResultsToCSV() {
    const courseFilter = document.getElementById('results-course-filter').value;
    
    if (!courseFilter) {
        Swal.fire({
            icon: 'warning',
            title: 'No Course Selected',
            text: 'Please select a course to export results.',
            confirmButtonColor: '#9B4030'
        });
        return;
    }
    
    // Download the CSV file
    window.location.href = `/api/lecturer/results/${courseFilter}/export`;
}

// ========== STUDENT ACCESS MANAGEMENT ==========

let currentAccessCourseId = null;
let excelStudentsData = [];

function openStudentAccessModal(courseId, courseCode, courseName) {
    currentAccessCourseId = courseId;
    document.getElementById('modal-course-name').textContent = `${courseCode} - ${courseName}`;
    document.getElementById('student-access-modal').classList.remove('hidden');
    
    // Setup tab switching
    setupAccessTabs();
    
    // Setup Excel upload handler
    document.getElementById('excel-file-input').addEventListener('change', handleExcelFileSelect);
    document.getElementById('manual-student-form').addEventListener('submit', handleManualStudentSubmit);
    document.getElementById('confirm-excel-upload').addEventListener('click', handleConfirmExcelUpload);
    document.getElementById('search-students').addEventListener('input', handleSearchStudents);
    
    // Load existing students
    loadCourseStudents();
}

function closeStudentAccessModal() {
    document.getElementById('student-access-modal').classList.add('hidden');
    currentAccessCourseId = null;
    excelStudentsData = [];
    
    // Reset forms
    document.getElementById('manual-student-form').reset();
    document.getElementById('excel-file-input').value = '';
    document.getElementById('excel-preview').classList.add('hidden');
}

function setupAccessTabs() {
    const tabs = [
        { id: 'manual', contentId: 'manual-entry-tab' },
        { id: 'excel', contentId: 'excel-upload-tab' },
        { id: 'list', contentId: 'view-students-tab' }
    ];
    
    tabs.forEach(tab => {
        document.getElementById(`${tab.id}-tab-btn`).addEventListener('click', () => {
            // Update buttons
            document.querySelectorAll('.access-tab-btn').forEach(btn => {
                btn.classList.remove('border-blue-600', 'text-blue-600');
                btn.classList.add('text-slate-500', 'border-transparent');
                btn.style.borderColor = 'transparent';
                btn.style.color = '';
            });
            
            const activeBtn = document.getElementById(`${tab.id}-tab-btn`);
            activeBtn.classList.remove('text-slate-500', 'border-transparent');
            activeBtn.style.borderColor = '#9B4030';
            activeBtn.style.color = '#9B4030';
            
            // Update content
            document.querySelectorAll('.access-tab-content').forEach(content => {
                content.classList.add('hidden');
            });
            document.getElementById(tab.contentId).classList.remove('hidden');
            
            if (tab.id === 'list') {
                loadCourseStudents();
            }
        });
    });
    
    // Show manual entry tab by default
    document.getElementById('manual-entry-tab').classList.remove('hidden');
}

async function handleManualStudentSubmit(e) {
    e.preventDefault();
    
    const studentId = document.getElementById('manual-student-id').value.trim();
    const studentName = document.getElementById('manual-student-name').value.trim();
    
    try {
        const response = await fetch(`/api/lecturer/courses/${currentAccessCourseId}/students`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ studentId, studentName })
        });
        
        if (response.ok) {
            await Swal.fire({
                icon: 'success',
                title: 'Success!',
                text: 'Student added successfully!',
                confirmButtonColor: '#9B4030',
                timer: 2000
            });
            
            document.getElementById('manual-student-form').reset();
            document.getElementById('manual-student-id').focus();
        } else {
            const error = await response.json();
            await Swal.fire({
                icon: 'error',
                title: 'Error',
                text: error.error || 'Failed to add student',
                confirmButtonColor: '#9B4030'
            });
        }
    } catch (error) {
        console.error('Failed to add student:', error);
        await Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'Error adding student. Please try again.',
            confirmButtonColor: '#9B4030'
        });
    }
}

function handleExcelFileSelect(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    const fileName = file.name.toLowerCase();
    const isCsv = fileName.endsWith('.csv');
    
    const reader = new FileReader();
    reader.onload = function(event) {
        try {
            let jsonData;
            
            if (isCsv) {
                // Parse CSV
                const text = event.target.result;
                const lines = text.split('\n').filter(line => line.trim());
                jsonData = lines.map(line => {
                    // Handle CSV with quotes and commas
                    const values = line.match(/(".*?"|[^,]+)(?=\s*,|\s*$)/g) || [];
                    return values.map(val => val.replace(/^"|"$/g, '').trim());
                });
            } else {
                // Parse Excel
                const data = new Uint8Array(event.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
                jsonData = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });
            }
            
            // Skip header row and parse data
            excelStudentsData = [];
            for (let i = 1; i < jsonData.length; i++) {
                const row = jsonData[i];
                if (row[0] && row[1]) {
                    excelStudentsData.push({
                        studentId: String(row[0]).trim(),
                        studentName: String(row[1]).trim()
                    });
                }
            }
            
            if (excelStudentsData.length === 0) {
                Swal.fire({
                    icon: 'warning',
                    title: 'No Data Found',
                    text: 'The file appears to be empty or incorrectly formatted.',
                    confirmButtonColor: '#9B4030'
                });
                return;
            }
            
            displayExcelPreview();
        } catch (error) {
            console.error('Error parsing file:', error);
            Swal.fire({
                icon: 'error',
                title: 'Error',
                text: 'Failed to read file. Please check the format.',
                confirmButtonColor: '#9B4030'
            });
        }
    };
    
    if (isCsv) {
        reader.readAsText(file);
    } else {
        reader.readAsArrayBuffer(file);
    }
}

function displayExcelPreview() {
    const preview = excelStudentsData.slice(0, 5);
    const tbody = document.getElementById('excel-preview-tbody');
    
    tbody.innerHTML = preview.map(student => `
        <tr>
            <td class="px-4 py-2 text-sm">${escapeHtml(student.studentId)}</td>
            <td class="px-4 py-2 text-sm">${escapeHtml(student.studentName)}</td>
        </tr>
    `).join('');
    
    document.getElementById('excel-preview').classList.remove('hidden');
}

function cancelExcelUpload() {
    excelStudentsData = [];
    document.getElementById('excel-file-input').value = '';
    document.getElementById('excel-preview').classList.add('hidden');
}

async function handleConfirmExcelUpload() {
    if (excelStudentsData.length === 0) return;
    
    const result = await Swal.fire({
        title: 'Confirm Upload',
        text: `Add ${excelStudentsData.length} students to this course?`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#9B4030',
        cancelButtonColor: '#6B7280',
        confirmButtonText: 'Yes, add them!'
    });
    
    if (!result.isConfirmed) return;
    
    try {
        const response = await fetch(`/api/lecturer/courses/${currentAccessCourseId}/students/bulk`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ students: excelStudentsData })
        });
        
        if (response.ok) {
            const data = await response.json();
            await Swal.fire({
                icon: 'success',
                title: 'Success!',
                html: `
                    <p>Students added successfully!</p>
                    <p class="text-sm text-slate-600 mt-2">
                        Added: ${data.added || excelStudentsData.length}<br>
                        ${data.skipped ? `Skipped (already enrolled): ${data.skipped}` : ''}
                    </p>
                `,
                confirmButtonColor: '#9B4030'
            });
            
            cancelExcelUpload();
        } else {
            const error = await response.json();
            await Swal.fire({
                icon: 'error',
                title: 'Error',
                text: error.error || 'Failed to add students',
                confirmButtonColor: '#9B4030'
            });
        }
    } catch (error) {
        console.error('Failed to upload students:', error);
        await Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'Error uploading students. Please try again.',
            confirmButtonColor: '#9B4030'
        });
    }
}

async function loadCourseStudents() {
    try {
        const response = await fetch(`/api/lecturer/courses/${currentAccessCourseId}/students`);
        if (response.ok) {
            const students = await response.json();
            displayStudentsList(students);
        }
    } catch (error) {
        console.error('Failed to load students:', error);
    }
}

function displayStudentsList(students) {
    const container = document.getElementById('students-list');
    
    if (students.length === 0) {
        container.innerHTML = '<div class="text-center text-slate-500 py-8">No students enrolled yet</div>';
        return;
    }
    
    container.innerHTML = students.map(student => `
        <div class="flex items-center justify-between p-4 bg-slate-50 rounded-lg hover:bg-slate-100 transition">
            <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold" style="background-color: #9B4030;">
                    ${student.student_name.charAt(0).toUpperCase()}
                </div>
                <div>
                    <p class="font-semibold text-slate-800">${escapeHtml(student.student_name)}</p>
                    <p class="text-sm text-slate-500">${escapeHtml(student.student_id)}</p>
                </div>
            </div>
            <button onclick="removeStudentAccess('${student.student_id}')" class="text-red-600 hover:bg-red-50 rounded-lg p-2 transition">
                <i class="ti ti-trash"></i>
            </button>
        </div>
    `).join('');
}

function handleSearchStudents(e) {
    const searchTerm = e.target.value.toLowerCase();
    const studentItems = document.querySelectorAll('#students-list > div');
    
    studentItems.forEach(item => {
        const text = item.textContent.toLowerCase();
        if (text.includes(searchTerm)) {
            item.style.display = '';
        } else {
            item.style.display = 'none';
        }
    });
}

async function removeStudentAccess(studentId) {
    const result = await Swal.fire({
        title: 'Remove Student?',
        text: 'This will revoke access to the exam for this student.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#EF4444',
        cancelButtonColor: '#6B7280',
        confirmButtonText: 'Yes, remove!'
    });
    
    if (!result.isConfirmed) return;
    
    try {
        const response = await fetch(`/api/lecturer/courses/${currentAccessCourseId}/students/${studentId}`, {
            method: 'DELETE'
        });
        
        if (response.ok) {
            await Swal.fire({
                icon: 'success',
                title: 'Removed!',
                text: 'Student access revoked.',
                confirmButtonColor: '#9B4030',
                timer: 2000
            });
            
            loadCourseStudents();
        } else {
            await Swal.fire({
                icon: 'error',
                title: 'Error',
                text: 'Failed to remove student',
                confirmButtonColor: '#9B4030'
            });
        }
    } catch (error) {
        console.error('Failed to remove student:', error);
        await Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'Error removing student',
            confirmButtonColor: '#9B4030'
        });
    }
}

// Manage Access Tab Functions
let csvWizardData = [];
let csvWizardHeaders = [];

// Populate course radio buttons when switching to manage access tab
function populateAccessCourseSelect() {
    const radioList = document.getElementById('access-course-radio-list');
    if (!radioList) return;
    
    radioList.innerHTML = '';
    
    if (courses.length === 0) {
        radioList.innerHTML = '<div class="text-slate-500 text-center py-4">No courses available. Please create a course first.</div>';
        return;
    }
    
    courses.forEach(course => {
        const radioWrapper = document.createElement('div');
        radioWrapper.className = 'flex items-center p-4 rounded-lg border-2 cursor-pointer hover:bg-slate-50 transition';
        radioWrapper.style.borderColor = '#e2e8f0';
        
        radioWrapper.innerHTML = `
            <input 
                type="radio" 
                id="course-${course.id}" 
                name="access-course" 
                value="${course.id}" 
                class="w-5 h-5 cursor-pointer" 
                style="accent-color: #9B4030;"
            />
            <label for="course-${course.id}" class="ml-3 text-slate-800 font-medium cursor-pointer flex-1">
                <span class="font-semibold">${course.course_code}</span> - ${course.course_name}
            </label>
        `;
        
        // Add click handler to entire wrapper
        radioWrapper.addEventListener('click', function(e) {
            if (e.target.tagName !== 'INPUT') {
                const radio = this.querySelector('input[type="radio"]');
                radio.checked = true;
            }
            // Update border color on selection
            document.querySelectorAll('#access-course-radio-list > div').forEach(div => {
                div.style.borderColor = '#e2e8f0';
                div.style.backgroundColor = '';
            });
            this.style.borderColor = '#9B4030';
            this.style.backgroundColor = 'rgba(155, 64, 48, 0.05)';
        });
        
        radioList.appendChild(radioWrapper);
    });
}

// Proceed to student list after selecting course
function proceedToStudentList() {
    const selectedRadio = document.querySelector('input[name="access-course"]:checked');
    const courseId = selectedRadio ? selectedRadio.value : null;
    
    if (!courseId) {
        Swal.fire({
            icon: 'warning',
            title: 'No Course Selected',
            text: 'Please select a course first',
            confirmButtonColor: '#9B4030'
        });
        return;
    }
    
    selectedCourseId = parseInt(courseId);
    const course = courses.find(c => c.id === selectedCourseId);
    
    if (course) {
        // Hide course selection step
        document.getElementById('access-step-course').classList.add('hidden');
        
        // Show student management step
        document.getElementById('access-step-students').classList.remove('hidden');
        
        // Update course name display
        document.getElementById('access-selected-course-display').textContent = `${course.course_code} - ${course.course_name}`;
        
        // Load students
        loadAccessStudents();
    }
}

// Change course
function changeAccessCourse() {
    document.getElementById('access-step-students').classList.add('hidden');
    document.getElementById('access-step-course').classList.remove('hidden');
    selectedCourseId = null;
}

// Show manual entry form
function showManualEntryForm() {
    // Hide CSV form if open
    document.getElementById('csv-import-form').classList.add('hidden');
    // Show manual form
    document.getElementById('manual-entry-form').classList.remove('hidden');
    // Scroll to form
    document.getElementById('manual-entry-form').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// Close manual entry form
function closeManualEntryForm() {
    document.getElementById('manual-entry-form').classList.add('hidden');
    document.getElementById('access-manual-student-form').reset();
}

// Handle manual student form submission
async function handleManualStudentSubmit(event) {
    event.preventDefault();
    
    if (!selectedCourseId) {
        await Swal.fire({
            icon: 'warning',
            title: 'No Course Selected',
            text: 'Please select a course first',
            confirmButtonColor: '#9B4030'
        });
        return;
    }
    
    const studentId = document.getElementById('access-manual-student-id').value.trim();
    const studentName = document.getElementById('access-manual-student-name').value.trim();
    
    if (!studentId || !studentName) {
        await Swal.fire({
            icon: 'warning',
            title: 'Missing Information',
            text: 'Please enter both student ID and name',
            confirmButtonColor: '#9B4030'
        });
        return;
    }
    
    try {
        const response = await fetch(`/api/lecturer/courses/${selectedCourseId}/students`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                studentId: studentId,
                studentName: studentName
            })
        });
        
        const data = await response.json();
        
        if (response.ok) {
            await Swal.fire({
                icon: 'success',
                title: 'Success',
                text: 'Student added successfully',
                confirmButtonColor: '#9B4030'
            });
            
            closeManualEntryForm();
            loadAccessStudents();
        } else {
            await Swal.fire({
                icon: 'error',
                title: 'Error',
                text: data.error || 'Failed to add student',
                confirmButtonColor: '#9B4030'
            });
        }
    } catch (error) {
        console.error('Error adding student:', error);
        await Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'An error occurred while adding student',
            confirmButtonColor: '#9B4030'
        });
    }
}

// Show CSV wizard modal
function showCsvWizard() {
    // Hide manual form if open
    const manualForm = document.getElementById('manual-entry-form');
    if (manualForm) {
        manualForm.classList.add('hidden');
    }
    
    // Show CSV import form
    document.getElementById('csv-import-form').classList.remove('hidden');
    
    // Reset to initial state
    document.getElementById('csv-wizard-file-input').value = '';
    document.getElementById('csv-wizard-preview').classList.add('hidden');
    document.getElementById('csv-wizard-controls').classList.add('hidden');
    const saveBtn = document.getElementById('csv-save-btn');
    if (saveBtn) saveBtn.classList.add('hidden');
}

// Close CSV wizard
function closeCsvWizard() {
    document.getElementById('csv-import-form').classList.add('hidden');
    document.getElementById('csv-wizard-file-input').value = '';
    document.getElementById('csv-wizard-preview').classList.add('hidden');
    document.getElementById('csv-wizard-controls').classList.add('hidden');
    const saveBtn = document.getElementById('csv-save-btn');
    if (saveBtn) saveBtn.classList.add('hidden');
    csvWizardData = [];
    csvWizardHeaders = [];
}

// Handle CSV file upload in wizard
function handleCsvWizardFileSelect(event) {
    const file = event.target.files[0];
    
    if (!file) return;
    
    if (!file.name.endsWith('.csv')) {
        Swal.fire({
            icon: 'error',
            title: 'Invalid File',
            text: 'Please upload a CSV file from Google Sheets',
            confirmButtonColor: '#9B4030'
        });
        event.target.value = '';
        return;
    }
    
    const reader = new FileReader();
    reader.onload = function(e) {
        const text = e.target.result;
        parseCsvWizard(text);
    };
    reader.readAsText(file);
}

// Parse CSV for wizard
function parseCsvWizard(text) {
    const lines = text.split('\n').filter(line => line.trim());
    
    if (lines.length === 0) {
        Swal.fire({
            icon: 'error',
            title: 'Empty File',
            text: 'The CSV file is empty',
            confirmButtonColor: '#9B4030'
        });
        return;
    }
    
    csvWizardData = lines.map(line => {
        return line.split(',').map(cell => cell.trim().replace(/^"|"$/g, ''));
    });
    
    csvWizardHeaders = csvWizardData[0];
    
    displayCsvWizardPreview();
    setupCsvWizardColumnSelectors();
}

// Display CSV preview and controls immediately
function displayCsvWizardPreview() {
    const tableBody = document.getElementById('csv-wizard-preview-table');
    tableBody.innerHTML = '';
    
    const previewRows = csvWizardData.slice(0, Math.min(10, csvWizardData.length));
    
    previewRows.forEach((row, rowIndex) => {
        const tr = document.createElement('tr');
        tr.className = rowIndex === 0 ? 'bg-slate-50' : 'bg-white';
        tr.dataset.rowIndex = rowIndex;
        
        row.forEach((cell, colIndex) => {
            const td = document.createElement('td');
            td.className = 'px-4 py-2 border-b border-slate-200';
            td.dataset.colIndex = colIndex;
            
            if (rowIndex === 0) {
                const letter = String.fromCharCode(65 + colIndex);
                td.innerHTML = `<div class="font-bold text-green-600">${letter}</div><div class="text-xs">${cell}</div>`;
            } else {
                td.textContent = cell;
            }
            
            tr.appendChild(td);
        });
        
        tableBody.appendChild(tr);
    });
    
    // Show controls and preview
    document.getElementById('csv-wizard-controls').classList.remove('hidden');
    document.getElementById('csv-wizard-preview').classList.remove('hidden');
    document.getElementById('csv-save-btn').classList.remove('hidden');
    
    // Set default end row
    document.getElementById('csv-wizard-end-row').value = csvWizardData.length;
    
    // Update count
    updateCsvCount();
}

// Setup column selectors
function setupCsvWizardColumnSelectors() {
    const idSelect = document.getElementById('csv-wizard-id-column');
    const nameSelect = document.getElementById('csv-wizard-name-column');
    
    idSelect.innerHTML = '<option value="">-- Select Column --</option>';
    nameSelect.innerHTML = '<option value="">-- Select Column --</option>';
    
    csvWizardHeaders.forEach((header, index) => {
        const letter = String.fromCharCode(65 + index);
        
        const option1 = document.createElement('option');
        option1.value = index;
        option1.textContent = `${letter} - ${header}`;
        
        const option2 = document.createElement('option');
        option2.value = index;
        option2.textContent = `${letter} - ${header}`;
        
        idSelect.appendChild(option1);
        nameSelect.appendChild(option2);
    });
    
    // Add event listeners to update preview highlighting when selections change
    idSelect.addEventListener('change', updatePreviewHighlighting);
    nameSelect.addEventListener('change', updatePreviewHighlighting);
    document.getElementById('csv-wizard-start-row').addEventListener('input', updatePreviewHighlighting);
    document.getElementById('csv-wizard-end-row').addEventListener('input', updatePreviewHighlighting);
}

// Update preview highlighting based on selections
function updatePreviewHighlighting() {
    const idColumnIndex = parseInt(document.getElementById('csv-wizard-id-column').value);
    const nameColumnIndex = parseInt(document.getElementById('csv-wizard-name-column').value);
    const startRow = parseInt(document.getElementById('csv-wizard-start-row').value);
    let endRow = parseInt(document.getElementById('csv-wizard-end-row').value);
    
    if (isNaN(endRow) || endRow < 1) {
        endRow = csvWizardData.length;
    }
    
    // Get all table cells
    const table = document.getElementById('csv-wizard-preview-table');
    const rows = table.querySelectorAll('tr');
    
    rows.forEach((row, rowIndex) => {
        const cells = row.querySelectorAll('td');
        const actualRowNumber = rowIndex + 1; // Row 1 is header (index 0)
        
        // Check if this row is in the selected range
        const isInRowRange = actualRowNumber >= startRow && actualRowNumber <= Math.min(endRow, 10);
        const isBeforeStart = actualRowNumber < startRow && rowIndex > 0; // Exclude header row
        const isAfterEnd = actualRowNumber > endRow && actualRowNumber <= 10;
        
        // Apply opacity to entire row if disabled
        if (isBeforeStart || isAfterEnd) {
            row.style.opacity = '0.3';
            row.style.pointerEvents = 'none';
        } else {
            row.style.opacity = '1';
            row.style.pointerEvents = 'auto';
        }
        
        cells.forEach((cell, colIndex) => {
            // Remove all previous highlighting
            cell.classList.remove('bg-blue-100', 'bg-green-100', 'bg-yellow-100', 'ring-2', 'ring-blue-500', 'ring-green-500');
            
            // Skip header row highlighting
            if (rowIndex === 0) {
                // Highlight selected columns in header
                if (colIndex === idColumnIndex) {
                    cell.classList.add('bg-blue-100', 'ring-2', 'ring-blue-500');
                } else if (colIndex === nameColumnIndex) {
                    cell.classList.add('bg-green-100', 'ring-2', 'ring-green-500');
                }
            } else {
                // Highlight data cells
                if (isInRowRange) {
                    if (colIndex === idColumnIndex) {
                        cell.classList.add('bg-blue-100');
                    } else if (colIndex === nameColumnIndex) {
                        cell.classList.add('bg-green-100');
                    } else {
                        cell.classList.add('bg-yellow-50');
                    }
                }
            }
        });
    });
    
    // Update count
    updateCsvCount();
}

// Update the count of students to be imported
function updateCsvCount() {
    const idColumnIndex = parseInt(document.getElementById('csv-wizard-id-column').value);
    const nameColumnIndex = parseInt(document.getElementById('csv-wizard-name-column').value);
    const startRow = parseInt(document.getElementById('csv-wizard-start-row').value);
    let endRow = parseInt(document.getElementById('csv-wizard-end-row').value);
    
    if (isNaN(endRow) || endRow < 1) {
        endRow = csvWizardData.length;
    }
    
    if (!isNaN(idColumnIndex) && !isNaN(nameColumnIndex) && !isNaN(startRow) && startRow >= 1 && endRow >= startRow) {
        const count = Math.max(0, endRow - startRow + 1);
        document.getElementById('csv-wizard-count').textContent = count;
    } else {
        document.getElementById('csv-wizard-count').textContent = '0';
    }
}

// Save CSV data to database
async function saveCsvToDatabase() {
    if (!selectedCourseId) {
        await Swal.fire({
            icon: 'warning',
            title: 'No Course Selected',
            text: 'Please select a course first',
            confirmButtonColor: '#9B4030'
        });
        return;
    }
    
    const idColumnIndex = parseInt(document.getElementById('csv-wizard-id-column').value);
    const nameColumnIndex = parseInt(document.getElementById('csv-wizard-name-column').value);
    const startRow = parseInt(document.getElementById('csv-wizard-start-row').value);
    let endRow = parseInt(document.getElementById('csv-wizard-end-row').value);
    
    if (isNaN(idColumnIndex) || isNaN(nameColumnIndex)) {
        await Swal.fire({
            icon: 'warning',
            title: 'Missing Selection',
            text: 'Please select both ID and Name columns',
            confirmButtonColor: '#9B4030'
        });
        return;
    }
    
    if (isNaN(startRow) || startRow < 1) {
        await Swal.fire({
            icon: 'warning',
            title: 'Invalid Row Range',
            text: 'Please enter a valid start row',
            confirmButtonColor: '#9B4030'
        });
        return;
    }
    
    if (isNaN(endRow) || endRow < 1) {
        endRow = csvWizardData.length;
    }
    
    if (endRow < startRow) {
        await Swal.fire({
            icon: 'warning',
            title: 'Invalid Row Range',
            text: 'End row must be greater than or equal to start row',
            confirmButtonColor: '#9B4030'
        });
        return;
    }
    
    // Get selected data
    const selectedData = csvWizardData.slice(startRow - 1, endRow).map(row => ({
        studentId: row[idColumnIndex],
        studentName: row[nameColumnIndex]
    })).filter(s => s.studentId && s.studentName);
    
    if (selectedData.length === 0) {
        await Swal.fire({
            icon: 'warning',
            title: 'No Data',
            text: 'No valid student data found in selected range',
            confirmButtonColor: '#9B4030'
        });
        return;
    }
    
    try {
        const response = await fetch(`/api/lecturer/courses/${selectedCourseId}/students/bulk`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ students: selectedData })
        });
        
        const data = await response.json();
        
        if (response.ok) {
            await Swal.fire({
                icon: 'success',
                title: 'Success',
                text: `Successfully added ${data.added} students to the course`,
                confirmButtonColor: '#9B4030',
                timer: 2000
            });
            
            closeCsvWizard();
            loadAccessStudents();
        } else {
            await Swal.fire({
                icon: 'error',
                title: 'Error',
                text: data.error || 'Failed to upload students',
                confirmButtonColor: '#9B4030'
            });
        }
    } catch (error) {
        console.error('Error uploading students:', error);
        await Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'An error occurred while uploading students',
            confirmButtonColor: '#9B4030'
        });
    }
}

// Remove old unused functions
function backToUpload() {}
function previewSelection() {}
function backToColumnSelection() {}
function confirmCsvUpload() {}
function proceedToColumnSelection() {}

// Load and display students
async function loadAccessStudents() {
    if (!selectedCourseId) return;
    
    try {
        const response = await fetch(`/api/lecturer/courses/${selectedCourseId}/students`);
        const data = await response.json();
        
        if (response.ok) {
            displayAccessStudents(data);
        } else {
            console.error('Error loading students:', data.error);
        }
    } catch (error) {
        console.error('Error loading students:', error);
    }
}

function displayAccessStudents(students) {
    const listDiv = document.getElementById('access-students-list');
    const countSpan = document.getElementById('access-student-count');
    
    if (!students || students.length === 0) {
        listDiv.innerHTML = '<div class="text-center text-slate-500 py-8">No students enrolled yet</div>';
        if (countSpan) countSpan.textContent = '0 students';
        return;
    }
    
    if (countSpan) countSpan.textContent = `${students.length} student${students.length !== 1 ? 's' : ''}`;
    
    listDiv.innerHTML = students.map(student => `
        <div class="flex items-center justify-between p-4 bg-slate-50 rounded-lg hover:bg-slate-100 transition">
            <div>
                <div class="font-semibold text-slate-800">${student.student_id}</div>
                <div class="text-sm text-slate-600">${student.student_name}</div>
            </div>
            <button onclick="removeAccessStudent('${student.student_id}')" 
                    class="text-red-600 hover:text-red-800 p-2 rounded hover:bg-red-50 transition">
                <i class="ti ti-trash text-lg"></i>
            </button>
        </div>
    `).join('');
}

async function removeAccessStudent(studentId) {
    if (!selectedCourseId) return;
    
    const result = await Swal.fire({
        icon: 'warning',
        title: 'Remove Student?',
        text: 'Are you sure you want to remove this student from the course?',
        showCancelButton: true,
        confirmButtonColor: '#9B4030',
        cancelButtonColor: '#6B7280',
        confirmButtonText: 'Yes, remove',
        cancelButtonText: 'Cancel'
    });
    
    if (!result.isConfirmed) return;
    
    try {
        const response = await fetch(`/api/lecturer/courses/${selectedCourseId}/students/${studentId}`, {
            method: 'DELETE'
        });
        
        const data = await response.json();
        
        if (response.ok) {
            await Swal.fire({
                icon: 'success',
                title: 'Removed',
                text: 'Student removed successfully',
                confirmButtonColor: '#9B4030',
                timer: 1500
            });
            
            loadAccessStudents();
        } else {
            await Swal.fire({
                icon: 'error',
                title: 'Error',
                text: data.error || 'Failed to remove student',
                confirmButtonColor: '#9B4030'
            });
        }
    } catch (error) {
        console.error('Error removing student:', error);
        await Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'An error occurred while removing student',
            confirmButtonColor: '#9B4030'
        });
    }
}

function searchAccessStudents() {
    const searchTerm = document.getElementById('access-search-students').value.toLowerCase();
    const studentItems = document.querySelectorAll('#access-students-list > div');
    
    studentItems.forEach(item => {
        const text = item.textContent.toLowerCase();
        if (text.includes(searchTerm)) {
            item.style.display = 'flex';
        } else {
            item.style.display = 'none';
        }
    });
}

// Setup event listeners when page loads
document.addEventListener('DOMContentLoaded', function() {
    // Manual form submit for new wizard
    const manualForm = document.getElementById('access-manual-student-form');
    if (manualForm) {
        manualForm.addEventListener('submit', handleManualStudentSubmit);
    }
    
    // CSV wizard file input
    const csvWizardFileInput = document.getElementById('csv-wizard-file-input');
    if (csvWizardFileInput) {
        csvWizardFileInput.addEventListener('change', handleCsvWizardFileSelect);
    }
    
    // Search input
    const searchInput = document.getElementById('access-search-students');
    if (searchInput) {
        searchInput.addEventListener('input', searchAccessStudents);
    }
});

// Update switchTab to populate course select when switching to manage-access
const originalSwitchTab = switchTab;
switchTab = function(tabName) {
    originalSwitchTab(tabName);
    
    if (tabName === 'manage-access') {
        populateAccessCourseSelect();
    }
};

