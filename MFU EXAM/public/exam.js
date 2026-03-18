// Exam JavaScript with Proctoring, Flagging, and Recording

const MAX_WARNINGS = 5;
const MAX_TAB_SWITCHES = 3;
const WARNING_COOLDOWN_MS = 8000;
const EXAM_DURATION_SECONDS = 15 * 60;

// WebSocket for live monitoring
let socket = null;
let videoStreamInterval = null;

const state = {
  courseId: null,
  studentId: null,
  warnings: 0,
  tabSwitches: 0,
  terminated: false,
  submitted: false,
  lastWarningAt: 0,
  timerRemaining: EXAM_DURATION_SECONDS,
  cameraErrorRegistered: false,
  cameraDeviceId: null,
  currentQuestionIndex: 0,
  questions: [],
  answers: {},
  flaggedQuestions: new Set(),
  mediaRecorder: null,
  recordedChunks: [],
  folderPath: null,
  cursorOutside: false,
  audioMuted: false, // Start unmuted so lecturer can hear
  cameraStream: null,
  audioRecorder: null,
  studentName: null
};

const elements = {
  examScreen: document.getElementById("exam-screen"),
  questionCard: document.getElementById("question-card"),
  questionNumber: document.getElementById("question-number"),
  questionProgress: document.getElementById("question-progress"),
  questionContent: document.getElementById("question-content"),
  prevBtn: document.getElementById("prev-btn"),
  nextBtn: document.getElementById("next-btn"),
  submitBtn: document.getElementById("submit-btn"),
  flagBtn: document.getElementById("flag-btn"),
  proctoringState: document.getElementById("proctoring-state"),
  warningCount: document.getElementById("warning-count"),
  tabCount: document.getElementById("tab-count"),
  cameraWidget: document.getElementById("camera-widget"),
  cameraContent: document.getElementById("camera-content"),
  cameraMinimized: document.getElementById("camera-minimized"),
  minimizeCameraBtn: document.getElementById("minimize-camera"),
  restoreCameraBtn: document.getElementById("restore-camera"),
  cameraStatus: document.getElementById("camera-status"),
  video: document.getElementById("exam-video"),
  canvas: document.getElementById("exam-canvas"),
  retryCameraBtn: document.getElementById("retry-camera"),
  micToggleBtn: document.getElementById("toggle-mic"),
  micHint: document.getElementById("mic-hint"),
  resultSection: document.getElementById("exam-result"),
  resultIcon: document.getElementById("result-icon"),
  resultMessage: document.getElementById("result-message"),
  resultScore: document.getElementById("result-score"),
  resultWarnings: document.getElementById("result-warnings"),
  resultTabs: document.getElementById("result-tabs"),
  resultTerminated: document.getElementById("result-terminated"),
  timer: document.getElementById("exam-timer"),
  courseInfo: document.getElementById("course-info")
};

let animationFrameId = null;
let faceDetector;
let timerIntervalId;

async function init() {
  // Get course ID from URL
  const urlParams = new URLSearchParams(window.location.search);
  state.courseId = urlParams.get('courseId');

  if (!state.courseId) {
    await Swal.fire({
      icon: 'error',
      title: 'Invalid Access',
      text: 'No course ID provided',
      confirmButtonColor: '#9B4030'
    });
    window.location.href = '/student-dashboard.html';
    return;
  }

  // Check authentication
  await checkAuth();
  
  // Generate folder path for this exam session
  await generateFolderPath();

  // Load course info and questions
  await loadCourseInfo();
  await loadExistingViolations();
  await loadQuestions();

  // Initialize WebSocket connection FIRST before camera
  await initWebSocket();

  // Setup camera and monitoring
  await initCamera();
  setupEventListeners();
  startTimer();
  startTabSwitchMonitor();
  setupCursorBoundaryDetection();
  updateMicrophoneButton();

  // Show first question
  renderQuestion();
}

async function checkAuth() {
  try {
    const response = await fetch('/api/student/me');
    if (!response.ok) {
      await Swal.fire({
        icon: 'error',
        title: 'Authentication Required',
        text: 'Please login first',
        confirmButtonColor: '#9B4030'
      });
      window.location.href = '/student-login.html';
    }
  } catch (error) {
    console.error('Auth check failed:', error);
    window.location.href = '/student-login.html';
  }
}

async function generateFolderPath() {
  try {
    const response = await fetch('/api/student/me');
    if (response.ok) {
      const student = await response.json();
      state.studentId = student.student_id;
      // Use only student ID as folder name
      state.folderPath = `uploads/${student.student_id}`;
      console.log('Folder path generated:', state.folderPath);
    }
  } catch (error) {
    console.error('Failed to generate folder path:', error);
    // Fallback to timestamp-based folder
    state.folderPath = `uploads/${Date.now()}`;
  }
}

async function loadCourseInfo() {
  try {
    const response = await fetch(`/api/exam/settings/${state.courseId}`);
    if (response.ok) {
      const settings = await response.json();
      // Update course info display
      elements.courseInfo.textContent = `Course ID: ${state.courseId}`;
    }
  } catch (error) {
    console.error('Failed to load course info:', error);
  }
}

function deriveStudentDisplayName(student) {
  if (!student) {
    return '';
  }

  if (typeof student.name === 'string' && student.name.trim().length > 0) {
    return student.name.trim();
  }

  const parts = [];
  if (typeof student.first_name === 'string') {
    parts.push(student.first_name.trim());
  }
  if (typeof student.last_name === 'string') {
    parts.push(student.last_name.trim());
  }
  const combined = parts.filter(Boolean).join(' ');
  if (combined.length > 0) {
    return combined;
  }

  if (typeof student.student_name === 'string' && student.student_name.trim().length > 0) {
    return student.student_name.trim();
  }

  return student.student_id ?? '';
}

async function loadExistingViolations() {
  try {
    const response = await fetch(`/api/exam/violations/${state.courseId}`);
    if (response.ok) {
      const data = await response.json();
      if (data.violations) {
        state.warnings = data.violations.camera_warnings || 0;
        state.tabSwitches = data.violations.tab_violations || 0;
        updateProctoringUI();
      }
    }
  } catch (error) {
    console.error('Failed to load existing violations:', error);
  }
}

async function loadQuestions() {
  try {
    const response = await fetch(`/api/exam/questions/${state.courseId}`);
    if (!response.ok) throw new Error('Failed to load questions');

    const data = await response.json();
    state.questions = data.questions || [];

    if (state.questions.length === 0) {
      await Swal.fire({
        icon: 'error',
        title: 'No Questions',
        text: 'This exam has no questions yet',
        confirmButtonColor: '#9B4030'
      });
      window.location.href = '/student-dashboard.html';
    }

    elements.questionProgress.textContent = `of ${state.questions.length}`;
  } catch (error) {
    console.error('Load questions error:', error);
    await Swal.fire({
      icon: 'error',
      title: 'Error',
      text: 'Failed to load exam questions',
      confirmButtonColor: '#9B4030'
    });
    window.location.href = '/student-dashboard.html';
  }
}

function setupEventListeners() {
  elements.prevBtn.addEventListener('click', () => navigateQuestion(-1));
  elements.nextBtn.addEventListener('click', () => navigateQuestion(1));
  elements.submitBtn.addEventListener('click', confirmSubmit);
  elements.flagBtn.addEventListener('click', toggleFlag);

  elements.minimizeCameraBtn.addEventListener('click', () => {
    elements.cameraContent.classList.add('hidden');
    elements.cameraMinimized.classList.remove('hidden');
  });

  elements.restoreCameraBtn.addEventListener('click', () => {
    elements.cameraContent.classList.remove('hidden');
    elements.cameraMinimized.classList.add('hidden');
  });

  elements.retryCameraBtn.addEventListener('click', initCamera);

  if (elements.micToggleBtn) {
    elements.micToggleBtn.addEventListener('click', () => {
      toggleAudio();
    });
  }

  // Make camera widget draggable
  makeDraggable(elements.cameraWidget);
}

function renderQuestion() {
  const question = state.questions[state.currentQuestionIndex];
  if (!question) return;

  elements.questionNumber.textContent = state.currentQuestionIndex + 1;

  // Update flag button
  const isFlagged = state.flaggedQuestions.has(question.id);
  if (isFlagged) {
    elements.flagBtn.classList.add('bg-yellow-100');
    elements.flagBtn.innerHTML = '<i class="ti ti-flag-filled"></i><span>Flagged</span>';
  } else {
    elements.flagBtn.classList.remove('bg-yellow-100');
    elements.flagBtn.innerHTML = '<i class="ti ti-flag"></i><span>Flag Question</span>';
  }

  // Render question text
  let html = `<p class="mb-6 text-lg font-semibold text-slate-800">${question.text}</p>`;

  // Render options based on type
  if (question.type === 'multiple_choice' || question.type === 'single_choice') {
    html += '<div class="space-y-3">';
    question.options.forEach((option, index) => {
      // For multiple_choice, answers are stored as arrays
      const isChecked = question.type === 'multiple_choice' 
        ? (Array.isArray(state.answers[question.id]) && state.answers[question.id].includes(option))
        : (state.answers[question.id] === option);
      const checked = isChecked ? 'checked' : '';
      const inputType = question.type === 'multiple_choice' ? 'checkbox' : 'radio';
      const onchangeHandler = question.type === 'multiple_choice' 
        ? `saveMultipleChoiceAnswer('${question.id}')`
        : `saveAnswer('${question.id}', this.value)`;
      html += `
        <label class="flex items-center gap-3 rounded-lg border-2 border-slate-200 p-4 cursor-pointer hover:border-[#9B4030] transition ${checked ? 'border-[#9B4030] bg-red-50' : ''}">
          <input type="${inputType}" name="question-${question.id}" value="${option}" ${checked} onchange="${onchangeHandler}" class="h-5 w-5 question-checkbox" style="accent-color: #9B4030;">
          <span class="text-slate-800">${option}</span>
        </label>
      `;
    });
    html += '</div>';
  } else if (question.type === 'true_false') {
    ['True', 'False'].forEach(option => {
      const checked = state.answers[question.id] === option ? 'checked' : '';
      html += `
        <label class="flex items-center gap-3 rounded-lg border-2 border-slate-200 p-4 cursor-pointer hover:border-[#9B4030] transition mb-3 ${checked ? 'border-[#9B4030] bg-red-50' : ''}">
          <input type="radio" name="question-${question.id}" value="${option}" ${checked} onchange="saveAnswer('${question.id}', this.value)" class="h-5 w-5" style="accent-color: #9B4030;">
          <span class="text-slate-800">${option}</span>
        </label>
      `;
    });
  }

  elements.questionContent.innerHTML = html;

  // Update navigation buttons
  elements.prevBtn.disabled = state.currentQuestionIndex === 0;
  elements.prevBtn.classList.toggle('opacity-50', state.currentQuestionIndex === 0);
  elements.prevBtn.classList.toggle('cursor-not-allowed', state.currentQuestionIndex === 0);

  const isLastQuestion = state.currentQuestionIndex === state.questions.length - 1;
  if (isLastQuestion) {
    elements.nextBtn.classList.add('hidden');
    elements.submitBtn.classList.remove('hidden');
  } else {
    elements.nextBtn.classList.remove('hidden');
    elements.submitBtn.classList.add('hidden');
  }
}

window.saveAnswer = function(questionId, value) {
  state.answers[questionId] = value;
  console.log('Answer saved:', questionId, value);
};

window.saveMultipleChoiceAnswer = function(questionId) {
  const checkboxes = document.querySelectorAll(`input[name="question-${questionId}"]:checked`);
  const selectedValues = Array.from(checkboxes).map(cb => cb.value);
  state.answers[questionId] = selectedValues;
  console.log('Multiple choice answer saved:', questionId, selectedValues);
};

function navigateQuestion(direction) {
  const newIndex = state.currentQuestionIndex + direction;
  if (newIndex >= 0 && newIndex < state.questions.length) {
    state.currentQuestionIndex = newIndex;
    renderQuestion();
  }
}

function toggleFlag() {
  const question = state.questions[state.currentQuestionIndex];
  if (state.flaggedQuestions.has(question.id)) {
    state.flaggedQuestions.delete(question.id);
  } else {
    state.flaggedQuestions.add(question.id);
  }
  renderQuestion();
}

async function confirmSubmit() {
  const result = await Swal.fire({
    title: 'Submit Exam?',
    text: 'Are you sure you want to submit your exam? This action cannot be undone.',
    icon: 'question',
    showCancelButton: true,
    confirmButtonColor: '#9B4030',
    cancelButtonColor: '#6B7280',
    confirmButtonText: 'Yes, Submit',
    cancelButtonText: 'Cancel'
  });

  if (result.isConfirmed) {
    await submitExam();
  }
}

async function submitExam() {
  state.submitted = true;
  stopMonitoring();
  cleanupWebSocket();

  const payload = {
    answers: state.answers,
    warnings: state.warnings,
    tabViolations: state.tabSwitches,
    terminated: state.terminated,
    flaggedQuestions: Array.from(state.flaggedQuestions),
    folderPath: state.folderPath
  };

  try {
    const response = await fetch(`/api/exam/submit/${state.courseId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const result = await response.json();

    // Stop and save video recording
    await stopRecording();

    showResultSection(result.summary ?? null, 'Exam submitted successfully.');
  } catch (error) {
    console.error('Submit failed', error);
    showResultSection(null, 'Submission error. Please contact support.');
  }
}

function showResultSection(summary, message) {
  elements.questionCard.classList.add('hidden');
  elements.resultSection.classList.remove('hidden');
  elements.resultMessage.textContent = message;

  if (summary) {
    elements.resultScore.textContent = `${summary.score}/${summary.total}`;
    elements.resultWarnings.textContent = summary.warnings;
    elements.resultTabs.textContent = summary.tabViolations;

    if (summary.terminated) {
      elements.resultTerminated.classList.remove('hidden');
      elements.resultIcon.classList.add('bg-red-100');
      elements.resultIcon.innerHTML = '<i class="ti ti-x text-5xl text-red-600"></i>';
    } else {
      elements.resultIcon.classList.add('bg-green-100');
      elements.resultIcon.innerHTML = '<i class="ti ti-check text-5xl text-green-600"></i>';
    }
  }
}

// Camera and Proctoring Functions
async function initCamera() {
  try {
    if (state.cameraStream) {
      state.cameraStream.getTracks().forEach((track) => track.stop());
      state.cameraStream = null;
    }

    const stream = await getCameraStream();
    elements.video.srcObject = stream;
    await elements.video.play();

    state.cameraStream = stream;
    applyAudioMuteState();
    updateMicrophoneButton();
    startAudioStreaming();

    elements.cameraStatus.textContent = 'Camera Active';
    elements.cameraStatus.classList.add('bg-green-600');
    elements.retryCameraBtn.classList.add('hidden');

    // Start video recording
    startRecording(stream);

    // Start face detection monitoring
    await loadFaceDetection();
    startFaceMonitoring();
  } catch (error) {
    console.error('Camera error:', error);
    handleCameraError();
  }
}

// ========== WEBSOCKET FOR LIVE MONITORING ==========

async function initWebSocket() {
  try {
    if (socket) {
      socket.disconnect();
    }

    socket = io();

    const response = await fetch('/api/student/me');
    if (!response.ok) {
      return;
    }

    const student = await response.json();
    state.studentName = deriveStudentDisplayName(student);
    const joinPayload = {
      studentId: student.student_id,
      studentName: state.studentName,
      courseId: state.courseId,
      audioMuted: state.audioMuted
    };

    const emitJoin = () => {
      if (socket?.connected) {
        socket.emit('student-join', joinPayload);
        setAudioMuted(state.audioMuted, { emit: true });
        console.log('Joined monitoring room for course', state.courseId);
      }
    };

    socket.on('connect', () => {
      emitJoin();
      // Restart audio streaming when socket reconnects to ensure chunks are sent
      if (state.cameraStream && !state.audioMuted && !state.audioRecorder) {
        startAudioStreaming();
      }
    });
    socket.on('connect_error', (err) => {
      console.error('Socket connection error:', err.message);
    });

    // Join immediately if already connected
    emitJoin();

    // Start streaming video frames to lecturer
    startVideoStreaming();

    socket.on('force-mute', () => {
      setAudioMuted(true, { emit: true });
      Swal.fire({
        icon: 'info',
        title: 'Microphone Muted',
        text: 'Your microphone has been muted by the lecturer.',
        timer: 2500,
        showConfirmButton: false,
        toast: true,
        position: 'top-end'
      });
    });

  } catch (error) {
    console.error('WebSocket initialization failed:', error);
  }
}

function startVideoStreaming() {
  if (videoStreamInterval) {
    clearInterval(videoStreamInterval);
  }

  const captureCanvas = document.createElement('canvas');
  const captureCtx = captureCanvas.getContext('2d');
  const CAPTURE_INTERVAL_MS = 66; // target ~15 fps for smooth monitoring
  const TARGET_WIDTH = 320;

  videoStreamInterval = setInterval(() => {
    if (state.terminated || state.submitted) {
      clearInterval(videoStreamInterval);
      videoStreamInterval = null;
      return;
    }

    const video = elements.video;
    if (!socket?.connected || video.readyState !== video.HAVE_ENOUGH_DATA || !video.videoWidth) {
      return;
    }

    const aspectRatio = video.videoHeight / video.videoWidth || (3 / 4);
    const targetWidth = TARGET_WIDTH;
    const targetHeight = Math.round(targetWidth * aspectRatio) || 240;

    if (captureCanvas.width !== targetWidth || captureCanvas.height !== targetHeight) {
      captureCanvas.width = targetWidth;
      captureCanvas.height = targetHeight;
    }

    captureCtx.drawImage(video, 0, 0, captureCanvas.width, captureCanvas.height);

    const imageData = captureCanvas.toDataURL('image/jpeg', 0.50);
    socket.emit('video-stream', imageData);
  }, CAPTURE_INTERVAL_MS);
}

function applyAudioMuteState() {
  if (!state.cameraStream) {
    return;
  }

  state.cameraStream.getAudioTracks().forEach((track) => {
    track.enabled = !state.audioMuted;
  });
}

function updateMicrophoneButton() {
  const button = elements.micToggleBtn;
  if (!button) {
    return;
  }

  const icon = button.querySelector('i');
  const label = button.querySelector('span');
  const hint = elements.micHint;
  button.setAttribute('aria-pressed', state.audioMuted ? 'false' : 'true');
  button.style.backgroundColor = state.audioMuted ? '#4B5563' : '#9B4030';

  if (icon) {
    icon.className = state.audioMuted ? 'ti ti-microphone-off' : 'ti ti-microphone';
  }

  if (label) {
    label.textContent = state.audioMuted ? 'Enable Microphone' : 'Mute Microphone';
  }

  if (hint) {
    hint.textContent = state.audioMuted ? 'Your microphone is muted.' : 'Microphone is live and recorded.';
    hint.style.color = state.audioMuted ? '#6B7280' : '#047857';
  }
}

function setAudioMuted(muted, options = {}) {
  const changed = state.audioMuted !== muted;
  state.audioMuted = muted;
  applyAudioMuteState();
  updateMicrophoneButton();

  // Emit status to server FIRST so it knows student is unmuted
  const shouldEmit = options.emit ?? changed;
  if (shouldEmit && socket && socket.connected) {
    socket.emit('toggle-audio', { muted });
    console.log('Sent mute status to server:', muted);
  }

  // Start or stop audio streaming based on mute state
  if (!state.audioMuted) {
    if (!state.audioRecorder && state.cameraStream) {
      console.log('Starting audio streaming after unmute');
      startAudioStreaming();
    }
  } else {
    if (state.audioRecorder) {
      console.log('Stopping audio streaming after mute');
      stopAudioStreaming();
    }
  }

  return changed;
}

function toggleAudio() {
  setAudioMuted(!state.audioMuted);
  return state.audioMuted;
}

function startAudioStreaming() {
  if (!state.cameraStream) {
    return;
  }

  const audioTracks = state.cameraStream.getAudioTracks().filter((track) => track.kind === 'audio');
  if (audioTracks.length === 0) {
    console.warn('No audio tracks available for streaming');
    return;
  }

  try {
    if (state.audioRecorder) {
      stopAudioStreaming();
    }

    const audioStream = new MediaStream([audioTracks[0]]);
    const desiredRate = 16000;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      console.warn('Web Audio API not supported; audio streaming disabled');
      return;
    }

    let audioContext;
    try {
      audioContext = new AudioContextClass({ sampleRate: desiredRate });
    } catch (contextError) {
      console.warn('Falling back to default AudioContext sample rate:', contextError);
      audioContext = new AudioContextClass();
    }
    const source = audioContext.createMediaStreamSource(audioStream);
    const processor = audioContext.createScriptProcessor(4096, 1, 1);
    const gain = audioContext.createGain();
    gain.gain.value = 0;

    processor.onaudioprocess = (event) => {
      if (!socket?.connected || state.audioMuted) {
        return;
      }

      const input = event.inputBuffer.getChannelData(0);
      if (!input || input.length === 0) {
        return;
      }

      const pcmBuffer = new ArrayBuffer(input.length * 2);
      const view = new DataView(pcmBuffer);
      for (let i = 0; i < input.length; i += 1) {
        const clamped = Math.max(-1, Math.min(1, input[i]));
        const scaled = clamped < 0 ? clamped * 0x8000 : clamped * 0x7FFF;
        const intSample = Math.max(-32768, Math.min(32767, Math.round(scaled)));
        view.setInt16(i * 2, intSample, true);
      }

      socket.emit('audio-chunk', {
        chunk: pcmBuffer,
        sampleRate: audioContext.sampleRate,
        channels: 1
      });
    };

    source.connect(processor);
    processor.connect(gain);
    gain.connect(audioContext.destination);

    audioContext.resume().catch((resumeError) => {
      console.warn('Audio context resume error:', resumeError);
    });

    state.audioRecorder = {
      context: audioContext,
      processor,
      source,
      gain,
      stream: audioStream
    };
    console.log('Audio PCM streaming started at sampleRate:', audioContext.sampleRate);
  } catch (error) {
    console.error('Failed to start audio streaming:', error);
  }
}

function stopAudioStreaming() {
  const recorder = state.audioRecorder;
  if (!recorder) {
    return;
  }

  try {
    recorder.processor.disconnect();
  } catch (error) {
    console.warn('Processor disconnect error:', error);
  }

  try {
    recorder.source.disconnect();
  } catch (error) {
    console.warn('Source disconnect error:', error);
  }

  try {
    recorder.gain.disconnect();
  } catch (error) {
    console.warn('Gain disconnect error:', error);
  }

  if (recorder.context && typeof recorder.context.close === 'function') {
    recorder.context.close().catch((closeError) => {
      console.warn('Audio context close error:', closeError);
    });
  }

  state.audioRecorder = null;
}

function arrayBufferToBase64(buffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, chunk);
  }
  return btoa(binary);
}

function cleanupWebSocket() {
  if (videoStreamInterval) {
    clearInterval(videoStreamInterval);
    videoStreamInterval = null;
  }
  stopAudioStreaming();
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

window.addEventListener('beforeunload', cleanupWebSocket);

async function getCameraStream() {
  return await navigator.mediaDevices.getUserMedia({
    video: { width: 640, height: 480 },
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true
    }
  });
}

function handleCameraError() {
  elements.cameraStatus.textContent = 'Camera Error';
  elements.cameraStatus.classList.add('bg-red-600');
  elements.retryCameraBtn.classList.remove('hidden');

  if (!state.cameraErrorRegistered) {
    state.cameraErrorRegistered = true;
    incrementWarning('Camera not detected or permission denied');
  }
}

async function loadFaceDetection() {
  try {
    if ('FaceDetector' in window) {
      faceDetector = new FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
    }
  } catch (error) {
    console.log('Face detection not available:', error);
  }
}

function startFaceMonitoring() {
  let lastWarningTime = 0;
  const FACE_CHECK_INTERVAL = 3000; // Check every 3 seconds
  
  const checkFace = async () => {
    if (state.terminated || state.submitted) {
      cancelAnimationFrame(animationFrameId);
      return;
    }

    const now = Date.now();
    
    // Use canvas-based detection as fallback
    if (elements.video.readyState === elements.video.HAVE_ENOUGH_DATA) {
      const canvas = elements.canvas;
      const ctx = canvas.getContext('2d');
      
      canvas.width = elements.video.videoWidth;
      canvas.height = elements.video.videoHeight;
      ctx.drawImage(elements.video, 0, 0, canvas.width, canvas.height);
      
      // Get image data to analyze brightness (basic face detection)
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;
      
      // Calculate average brightness in center region (where face should be)
      let brightness = 0;
      let pixels = 0;
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;
      const regionSize = Math.min(canvas.width, canvas.height) / 3;
      
      for (let y = centerY - regionSize/2; y < centerY + regionSize/2; y += 5) {
        for (let x = centerX - regionSize/2; x < centerX + regionSize/2; x += 5) {
          const i = (Math.floor(y) * canvas.width + Math.floor(x)) * 4;
          brightness += (data[i] + data[i+1] + data[i+2]) / 3;
          pixels++;
        }
      }
      
      const avgBrightness = brightness / pixels;
      
      // If center region is too dark (< 40) or too bright (> 240), likely no face
      if (now - lastWarningTime > FACE_CHECK_INTERVAL) {
        if (avgBrightness < 40) {
          incrementWarning('Face not clearly visible (too dark)');
          lastWarningTime = now;
        } else if (avgBrightness > 240) {
          incrementWarning('Face not clearly visible (too bright/no face)');
          lastWarningTime = now;
        }
      }
      
      // Try FaceDetector API if available (better detection)
      if (faceDetector) {
        try {
          const faces = await faceDetector.detect(elements.video);
          
          if (now - lastWarningTime > FACE_CHECK_INTERVAL) {
            if (faces.length === 0) {
              // No face detected
              incrementWarning('No face detected in camera');
              lastWarningTime = now;
            } else {
              const face = faces[0];
              const bbox = face.boundingBox;
              
              if (bbox) {
                const faceWidth = bbox.width;
                const faceHeight = bbox.height;
                const faceArea = faceWidth * faceHeight;
                const videoArea = canvas.width * canvas.height;
                const faceRatio = faceArea / videoArea;
                
                // Face too small (person too far) or too large (too close/not facing)
                if (faceRatio < 0.05) {
                  incrementWarning('Face too far from camera');
                  lastWarningTime = now;
                } else if (faceRatio > 0.6) {
                  incrementWarning('Face too close or not facing camera');
                  lastWarningTime = now;
                }
                
                // Check aspect ratio for face orientation
                const aspectRatio = faceWidth / faceHeight;
                
                // Normal face: 0.7-0.9, turned away: very different ratio
                if (aspectRatio < 0.5 || aspectRatio > 1.3) {
                  incrementWarning('Face not facing camera (turned away)');
                  lastWarningTime = now;
                }
              }
            }
          }
        } catch (error) {
          console.error('Face detection error:', error);
        }
      }
    }

    animationFrameId = requestAnimationFrame(checkFace);
  };

  checkFace();
}

async function capturePhoto(reason) {
  try {
    const canvas = elements.canvas;
    const ctx = canvas.getContext('2d');
    canvas.width = elements.video.videoWidth;
    canvas.height = elements.video.videoHeight;
    ctx.drawImage(elements.video, 0, 0, canvas.width, canvas.height);
    
    // Convert canvas to blob
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    
    // Upload photo to server
    if (blob && state.folderPath) {
      const formData = new FormData();
      // IMPORTANT: Add fields BEFORE file so multer can read them
      formData.append('folderPath', state.folderPath);
      formData.append('courseId', state.courseId);
      formData.append('reason', reason);
      formData.append('photo', blob, `warning_${Date.now()}.jpg`);
      
      await fetch('/api/exam/upload-photo', {
        method: 'POST',
        body: formData
      });
      
      console.log('Photo captured and uploaded:', reason);
    }
  } catch (error) {
    console.error('Failed to capture photo:', error);
  }
}

function incrementWarning(reason) {
  const now = Date.now();
  if (now - state.lastWarningAt < WARNING_COOLDOWN_MS) return;

  state.lastWarningAt = now;
  state.warnings++;
  elements.warningCount.textContent = `${state.warnings}/${MAX_WARNINGS}`;
  
  // Capture photo on warning
  capturePhoto(reason);

  if (state.warnings >= MAX_WARNINGS) {
    terminateExam(`Exam terminated: Maximum warnings reached (${reason})`);
  } else {
    elements.cameraWidget.classList.add('warning-active');
    setTimeout(() => elements.cameraWidget.classList.remove('warning-active'), 2000);
  }
}

function startTabSwitchMonitor() {
  document.addEventListener('visibilitychange', () => {
    if (state.terminated || state.submitted) return;

    if (document.hidden) {
      state.tabSwitches++;
      elements.tabCount.textContent = `${state.tabSwitches}/${MAX_TAB_SWITCHES}`;

      if (state.tabSwitches >= MAX_TAB_SWITCHES) {
        terminateExam('Exam terminated: Maximum tab switches exceeded');
      }
    }
  });
}

function startTimer() {
  timerIntervalId = setInterval(() => {
    if (state.terminated || state.submitted) {
      clearInterval(timerIntervalId);
      return;
    }

    state.timerRemaining--;
    updateTimerDisplay();

    if (state.timerRemaining <= 0) {
      terminateExam('Time expired');
      submitExam();
    }
  }, 1000);
}

function setupCursorBoundaryDetection() {
  const questionCard = elements.questionCard;
  
  questionCard.addEventListener('mouseleave', async (e) => {
    if (state.terminated || state.submitted) return;
    
    // Check if the mouse is leaving to click a button or staying within card bounds
    const relatedTarget = e.relatedTarget;
    
    // Don't trigger if mouse is going to a button, input, or staying within the card
    if (relatedTarget) {
      // Check if related target is within the question card
      if (questionCard.contains(relatedTarget)) {
        return;
      }
      
      // Check if related target is a button or clickable element
      if (relatedTarget.tagName === 'BUTTON' || 
          relatedTarget.tagName === 'INPUT' ||
          relatedTarget.closest('button') ||
          relatedTarget.closest('.swal2-container')) {
        return;
      }
    }
    
    if (!state.cursorOutside) {
      state.cursorOutside = true;
      questionCard.style.borderColor = '#EF4444'; // Red border
      
      // Add warning after cursor leaves
      incrementWarning('Cursor left exam area');
      
      // Show SweetAlert warning
      await Swal.fire({
        icon: 'warning',
        title: 'Warning!',
        text: 'Please keep your cursor within the exam area.',
        timer: 3000,
        timerProgressBar: true,
        showConfirmButton: false,
        toast: true,
        position: 'top-end',
        background: '#FEE2E2',
        iconColor: '#9B4030',
        customClass: {
          popup: 'colored-toast'
        }
      });
    }
  });
  
  questionCard.addEventListener('mouseenter', () => {
    if (state.terminated || state.submitted) return;
    
    if (state.cursorOutside) {
      state.cursorOutside = false;
      questionCard.style.borderColor = '#9B4030'; // Restore burgundy border
    }
  });
}

function updateTimerDisplay() {
  const minutes = Math.floor(state.timerRemaining / 60);
  const seconds = state.timerRemaining % 60;
  elements.timer.textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;

  if (state.timerRemaining <= 60) {
    elements.timer.classList.add('text-red-600');
  }
}

async function terminateExam(message) {
  if (state.terminated) return;
  state.terminated = true;
  elements.questionCard.classList.add('pointer-events-none', 'opacity-50');
  elements.proctoringState.innerHTML = `
    <div class="text-center">
      <span class="text-red-600 font-bold">${message}</span>
    </div>
  `;
  elements.proctoringState.classList.remove('from-green-50', 'to-emerald-50', 'border-green-200');
  elements.proctoringState.classList.add('bg-red-50', 'border-red-200');

  // Capture termination photo
  await capturePhoto('Exam Terminated: ' + message);
  
  stopMonitoring();
  submitExam();
}

function stopMonitoring() {
  if (animationFrameId) cancelAnimationFrame(animationFrameId);
  if (timerIntervalId) clearInterval(timerIntervalId);
  stopAudioStreaming();
}

// Video Recording Functions
function startRecording(stream) {
  try {
    const options = { mimeType: 'video/webm;codecs=vp9' };
    if (!MediaRecorder.isTypeSupported(options.mimeType)) {
      options.mimeType = 'video/webm';
    }

    state.mediaRecorder = new MediaRecorder(stream, options);

    state.mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        state.recordedChunks.push(event.data);
      }
    };

    state.mediaRecorder.start(1000); // Collect data every second
    console.log('Video recording started');
  } catch (error) {
    console.error('Failed to start recording:', error);
  }
}

async function stopRecording() {
  if (!state.mediaRecorder || state.mediaRecorder.state === 'inactive') return;

  return new Promise((resolve) => {
    state.mediaRecorder.onstop = async () => {
      const blob = new Blob(state.recordedChunks, { type: 'video/webm' });
      
      console.log('Recording stopped. Video blob size:', blob.size, 'bytes');
      
      // Upload video to server
      if (blob.size > 0 && state.folderPath) {
        try {
          const formData = new FormData();
          // IMPORTANT: Add fields BEFORE file so multer can read them
          formData.append('folderPath', state.folderPath);
          formData.append('courseId', state.courseId);
          formData.append('video', blob, 'exam-recording.webm');
          
          const response = await fetch('/api/exam/upload-video', {
            method: 'POST',
            body: formData
          });
          
          if (response.ok) {
            console.log('Video uploaded successfully to:', state.folderPath);
          } else {
            console.error('Video upload failed');
          }
        } catch (error) {
          console.error('Failed to upload video:', error);
        }
      }

      resolve();
    };

    state.mediaRecorder.stop();
    
    // Stop all tracks
    if (elements.video.srcObject) {
      elements.video.srcObject.getTracks().forEach(track => track.stop());
    }
    stopAudioStreaming();
    state.cameraStream = null;
    elements.video.srcObject = null;
  });
}

// Utility Functions
function makeDraggable(element) {
  let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;
  const dragHandle = element.querySelector('.drag-handle');

  if (dragHandle) {
    dragHandle.onmousedown = dragMouseDown;
  }

  function dragMouseDown(e) {
    e.preventDefault();
    pos3 = e.clientX;
    pos4 = e.clientY;
    document.onmouseup = closeDragElement;
    document.onmousemove = elementDrag;
  }

  function elementDrag(e) {
    e.preventDefault();
    pos1 = pos3 - e.clientX;
    pos2 = pos4 - e.clientY;
    pos3 = e.clientX;
    pos4 = e.clientY;
    element.style.top = (element.offsetTop - pos2) + "px";
    element.style.left = (element.offsetLeft - pos1) + "px";
    element.style.right = 'auto';
  }

  function closeDragElement() {
    document.onmouseup = null;
    document.onmousemove = null;
  }
}

// Initialize on page load
window.addEventListener('DOMContentLoaded', init);
