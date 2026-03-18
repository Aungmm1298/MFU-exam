// Manage Student Access JavaScript

let currentCourseId = null;
let uploadedStudentsData = [];
let csvRawData = []; // Store raw CSV data for column/row selection

// Check authentication and load course info
window.addEventListener('DOMContentLoaded', async () => {
    await checkAuth();
    await loadCourseInfo();
    setupEventListeners();
    setupTabs();
});

async function checkAuth() {
    try {
        const response = await fetch('/api/lecturer/me');
        if (!response.ok) {
            window.location.href = '/lecturer-login.html';
            return;
        }
        const lecturer = await response.json();
        document.getElementById('lecturer-name').textContent = lecturer.name;
    } catch (error) {
        console.error('Auth check failed:', error);
        window.location.href = '/lecturer-login.html';
    }
}

async function loadCourseInfo() {
    const urlParams = new URLSearchParams(window.location.search);
    currentCourseId = urlParams.get('courseId');
    
    if (!currentCourseId) {
        await Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'No course selected',
            confirmButtonColor: '#9B4030'
        });
        window.location.href = '/lecturer-dashboard.html';
        return;
    }
    
    try {
        const response = await fetch('/api/lecturer/courses');
        if (response.ok) {
            const courses = await response.json();
            const course = courses.find(c => c.id == currentCourseId);
            if (course) {
                document.getElementById('course-info').textContent = 
                    `${course.course_code} - ${course.course_name}`;
            }
        }
    } catch (error) {
        console.error('Failed to load course info:', error);
    }
}

function setupEventListeners() {
    // Step 1: Choose method
    document.getElementById('choose-manual').addEventListener('click', () => goToStep(2, 'manual'));
    document.getElementById('choose-csv').addEventListener('click', () => goToStep(2, 'csv'));
    
    // Step 2: Back buttons
    document.getElementById('back-from-manual').addEventListener('click', () => goToStep(1));
    document.getElementById('back-from-csv').addEventListener('click', () => goToStep(1));
    
    // Step 3: Add more students
    document.getElementById('add-more-students').addEventListener('click', () => goToStep(1));
    
    // Manual form
    document.getElementById('manual-student-form').addEventListener('submit', handleManualSubmit);
    
    // File upload
    document.getElementById('file-input').addEventListener('change', handleFileSelect);
    document.getElementById('preview-selection').addEventListener('click', previewSelectedData);
    document.getElementById('confirm-upload').addEventListener('click', handleConfirmUpload);
    
    // Search
    document.getElementById('search-students').addEventListener('input', handleSearch);
}

function setupTabs() {
    // Wizard is now controlled by goToStep function
}

function goToStep(stepNumber, method = null) {
    // Hide all steps
    document.querySelectorAll('.wizard-step').forEach(step => {
        step.classList.add('hidden');
    });
    
    // Update step indicators
    updateStepIndicator(stepNumber);
    
    // Show the appropriate step
    if (stepNumber === 1) {
        document.getElementById('step1-content').classList.remove('hidden');
    } else if (stepNumber === 2) {
        if (method === 'manual') {
            document.getElementById('manual-entry-tab').classList.remove('hidden');
        } else if (method === 'csv') {
            document.getElementById('file-upload-tab').classList.remove('hidden');
        }
    } else if (stepNumber === 3) {
        document.getElementById('view-students-tab').classList.remove('hidden');
        loadStudents();
    }
}

function updateStepIndicator(activeStep) {
    const steps = [1, 2, 3];
    const color = '#9B4030';
    
    steps.forEach(step => {
        const circle = document.getElementById(`step${step}-circle`);
        const label = document.getElementById(`step${step}-label`);
        
        if (step <= activeStep) {
            circle.style.backgroundColor = color;
            circle.classList.remove('bg-slate-200', 'text-slate-500');
            circle.classList.add('text-white');
            label.style.color = color;
            label.classList.remove('text-slate-500');
        } else {
            circle.style.backgroundColor = '';
            circle.classList.add('bg-slate-200', 'text-slate-500');
            circle.classList.remove('text-white');
            label.style.color = '';
            label.classList.add('text-slate-500');
        }
    });
}

// ========== MANUAL ENTRY ==========

async function handleManualSubmit(e) {
    e.preventDefault();
    
    const studentId = document.getElementById('manual-student-id').value.trim();
    const studentName = document.getElementById('manual-student-name').value.trim();
    
    try {
        const response = await fetch(`/api/lecturer/courses/${currentCourseId}/students`, {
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
            
            // Go to step 3 to view students
            goToStep(3);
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

// ========== FILE UPLOAD ==========

function handleFileSelect(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    const fileName = file.name.toLowerCase();
    
    // Only accept CSV files
    if (!fileName.endsWith('.csv')) {
        Swal.fire({
            icon: 'error',
            title: 'Invalid File Type',
            text: 'Please upload a CSV file exported from Google Sheets.',
            confirmButtonColor: '#9B4030'
        });
        e.target.value = ''; // Reset file input
        return;
    }
    
    const reader = new FileReader();
    reader.onload = function(event) {
        try {
            // Parse CSV
            const text = event.target.result;
            const lines = text.split('\n').filter(line => line.trim());
            csvRawData = lines.map(line => {
                const values = line.match(/(".*?"|[^,]+)(?=\s*,|\s*$)/g) || [];
                return values.map(val => val.replace(/^"|"$/g, '').trim());
            });
            
            if (csvRawData.length === 0) {
                Swal.fire({
                    icon: 'warning',
                    title: 'Empty File',
                    text: 'The CSV file appears to be empty.',
                    confirmButtonColor: '#9B4030'
                });
                return;
            }
            
            displayCsvPreview();
            setupColumnSelectors();
            document.getElementById('column-row-selection').classList.remove('hidden');
            
        } catch (error) {
            console.error('Error parsing CSV:', error);
            Swal.fire({
                icon: 'error',
                title: 'Error',
                text: 'Failed to read CSV file. Please check the format.',
                confirmButtonColor: '#9B4030'
            });
        }
    };
    
    reader.readAsText(file);
}

function displayCsvPreview() {
    const previewRows = csvRawData.slice(0, 10); // Show first 10 rows
    const maxColumns = Math.max(...csvRawData.map(row => row.length));
    
    const table = document.getElementById('csv-preview-table');
    
    // Create column headers (A, B, C, ...)
    let headerHtml = '<thead class="bg-slate-100"><tr><th class="px-2 py-2 text-xs font-medium text-slate-500 border-r">#</th>';
    for (let i = 0; i < maxColumns; i++) {
        const colLetter = String.fromCharCode(65 + i); // A, B, C, ...
        headerHtml += `<th class="px-4 py-2 text-xs font-medium text-slate-700 text-center border-r">${colLetter}</th>`;
    }
    headerHtml += '</tr></thead>';
    
    // Create data rows
    let bodyHtml = '<tbody class="divide-y divide-slate-200">';
    previewRows.forEach((row, rowIndex) => {
        bodyHtml += `<tr class="hover:bg-slate-50">`;
        bodyHtml += `<td class="px-2 py-2 text-xs text-slate-500 border-r font-medium">${rowIndex + 1}</td>`;
        for (let i = 0; i < maxColumns; i++) {
            const value = row[i] || '';
            bodyHtml += `<td class="px-4 py-2 text-sm border-r">${escapeHtml(value)}</td>`;
        }
        bodyHtml += '</tr>';
    });
    bodyHtml += '</tbody>';
    
    table.innerHTML = headerHtml + bodyHtml;
}

function setupColumnSelectors() {
    const maxColumns = Math.max(...csvRawData.map(row => row.length));
    
    const idSelect = document.getElementById('id-column-select');
    const nameSelect = document.getElementById('name-column-select');
    
    // Clear and populate options
    idSelect.innerHTML = '<option value="">-- Select Column --</option>';
    nameSelect.innerHTML = '<option value="">-- Select Column --</option>';
    
    for (let i = 0; i < maxColumns; i++) {
        const colLetter = String.fromCharCode(65 + i); // A, B, C, ...
        const firstRowValue = csvRawData[0][i] || '';
        const optionText = `${colLetter} - ${firstRowValue}`;
        
        idSelect.innerHTML += `<option value="${i}">${optionText}</option>`;
        nameSelect.innerHTML += `<option value="${i}">${optionText}</option>`;
    }
    
    // Auto-select if first row looks like headers
    if (csvRawData.length > 0) {
        const firstRow = csvRawData[0];
        firstRow.forEach((header, index) => {
            const headerLower = header.toLowerCase();
            if (headerLower.includes('id') || headerLower.includes('student id')) {
                idSelect.value = index;
            }
            if (headerLower.includes('name') || headerLower.includes('student name')) {
                nameSelect.value = index;
            }
        });
    }
}

function previewSelectedData() {
    const idColumnIndex = parseInt(document.getElementById('id-column-select').value);
    const nameColumnIndex = parseInt(document.getElementById('name-column-select').value);
    const startRow = parseInt(document.getElementById('start-row').value) || 2;
    const endRowInput = document.getElementById('end-row').value;
    const endRow = endRowInput ? parseInt(endRowInput) : csvRawData.length;
    
    // Validation
    if (isNaN(idColumnIndex) || isNaN(nameColumnIndex)) {
        Swal.fire({
            icon: 'warning',
            title: 'Selection Required',
            text: 'Please select both Student ID and Student Name columns.',
            confirmButtonColor: '#9B4030'
        });
        return;
    }
    
    if (idColumnIndex === nameColumnIndex) {
        Swal.fire({
            icon: 'warning',
            title: 'Invalid Selection',
            text: 'Student ID and Name must be different columns.',
            confirmButtonColor: '#9B4030'
        });
        return;
    }
    
    if (startRow < 1 || startRow > csvRawData.length) {
        Swal.fire({
            icon: 'warning',
            title: 'Invalid Row',
            text: 'Start row is out of range.',
            confirmButtonColor: '#9B4030'
        });
        return;
    }
    
    // Extract selected data
    uploadedStudentsData = [];
    for (let i = startRow - 1; i < Math.min(endRow, csvRawData.length); i++) {
        const row = csvRawData[i];
        const studentId = row[idColumnIndex];
        const studentName = row[nameColumnIndex];
        
        if (studentId && studentName && studentId.trim() && studentName.trim()) {
            uploadedStudentsData.push({
                studentId: String(studentId).trim(),
                studentName: String(studentName).trim()
            });
        }
    }
    
    if (uploadedStudentsData.length === 0) {
        Swal.fire({
            icon: 'warning',
            title: 'No Data Found',
            text: 'No valid student data found in the selected range.',
            confirmButtonColor: '#9B4030'
        });
        return;
    }
    
    // Display preview
    const preview = uploadedStudentsData.slice(0, 5);
    const tbody = document.getElementById('selected-preview-tbody');
    
    tbody.innerHTML = preview.map(student => `
        <tr>
            <td class="px-4 py-2 text-sm">${escapeHtml(student.studentId)}</td>
            <td class="px-4 py-2 text-sm">${escapeHtml(student.studentName)}</td>
        </tr>
    `).join('');
    
    document.getElementById('total-count').textContent = uploadedStudentsData.length;
    document.getElementById('selected-preview').classList.remove('hidden');
    document.getElementById('confirm-upload').disabled = false;
    
    Swal.fire({
        icon: 'success',
        title: 'Preview Ready',
        text: `Found ${uploadedStudentsData.length} students ready to import.`,
        confirmButtonColor: '#9B4030',
        timer: 2000
    });
}

function cancelUpload() {
    uploadedStudentsData = [];
    csvRawData = [];
    document.getElementById('file-input').value = '';
    document.getElementById('column-row-selection').classList.add('hidden');
    document.getElementById('selected-preview').classList.add('hidden');
    document.getElementById('confirm-upload').disabled = true;
}

async function handleConfirmUpload() {
    if (uploadedStudentsData.length === 0) return;
    
    const result = await Swal.fire({
        title: 'Confirm Upload',
        text: `Add ${uploadedStudentsData.length} students to this course?`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#9B4030',
        cancelButtonColor: '#6B7280',
        confirmButtonText: 'Yes, add them!'
    });
    
    if (!result.isConfirmed) return;
    
    try {
        const response = await fetch(`/api/lecturer/courses/${currentCourseId}/students/bulk`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ students: uploadedStudentsData })
        });
        
        if (response.ok) {
            const data = await response.json();
            await Swal.fire({
                icon: 'success',
                title: 'Success!',
                html: `
                    <p>Students added successfully!</p>
                    <p class="text-sm text-slate-600 mt-2">
                        Added: ${data.added || uploadedStudentsData.length}<br>
                        ${data.skipped ? `Skipped (already enrolled): ${data.skipped}` : ''}
                    </p>
                `,
                confirmButtonColor: '#9B4030'
            });
            
            cancelUpload();
            
            // Go to step 3 to view students
            goToStep(3);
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

// ========== VIEW STUDENTS ==========

async function loadStudents() {
    try {
        const response = await fetch(`/api/lecturer/courses/${currentCourseId}/students`);
        if (response.ok) {
            const students = await response.json();
            displayStudents(students);
            document.getElementById('student-count').textContent = students.length;
        }
    } catch (error) {
        console.error('Failed to load students:', error);
    }
}

function displayStudents(students) {
    const container = document.getElementById('students-list');
    
    if (students.length === 0) {
        container.innerHTML = '<div class="text-center text-slate-500 py-8">No students enrolled yet</div>';
        return;
    }
    
    container.innerHTML = students.map(student => `
        <div class="flex items-center justify-between p-4 bg-slate-50 rounded-lg hover:bg-slate-100 transition student-item" data-student-id="${escapeHtml(student.student_id)}" data-student-name="${escapeHtml(student.student_name)}">
            <div class="flex items-center gap-3">
                <div class="w-12 h-12 rounded-full flex items-center justify-center text-white font-semibold text-lg" style="background-color: #9B4030;">
                    ${student.student_name.charAt(0).toUpperCase()}
                </div>
                <div>
                    <p class="font-semibold text-slate-800">${escapeHtml(student.student_name)}</p>
                    <p class="text-sm text-slate-500">${escapeHtml(student.student_id)}</p>
                </div>
            </div>
            <button onclick="removeStudent('${escapeHtml(student.student_id)}')" class="text-red-600 hover:bg-red-50 rounded-lg p-2 transition">
                <i class="ti ti-trash text-xl"></i>
            </button>
        </div>
    `).join('');
}

function handleSearch(e) {
    const searchTerm = e.target.value.toLowerCase();
    const studentItems = document.querySelectorAll('.student-item');
    
    studentItems.forEach(item => {
        const studentId = item.dataset.studentId.toLowerCase();
        const studentName = item.dataset.studentName.toLowerCase();
        
        if (studentId.includes(searchTerm) || studentName.includes(searchTerm)) {
            item.style.display = '';
        } else {
            item.style.display = 'none';
        }
    });
}

async function removeStudent(studentId) {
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
        const response = await fetch(`/api/lecturer/courses/${currentCourseId}/students/${studentId}`, {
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
            
            loadStudents();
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

// ========== UTILITY ==========

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
