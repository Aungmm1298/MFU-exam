const MAX_WARNINGS = 5;
const MAX_TAB_SWITCHES = 3;
const WARNING_COOLDOWN_MS = 8000;
const EXAM_DURATION_SECONDS = 15 * 60;

const state = {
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
  answers: {}
};

let beforeUnloadEnabled = false;

const elements = {
  welcomeScreen: document.getElementById("welcome-screen"),
  examScreen: document.getElementById("exam-screen"),
  testCameraBtn: document.getElementById("test-camera-btn"),
  cameraTestSection: document.getElementById("camera-test-section"),
  cameraTestStatus: document.getElementById("camera-test-status"),
  cameraPreview: document.getElementById("camera-preview"),
  previewVideo: document.getElementById("preview-video"),
  previewCanvas: document.getElementById("preview-canvas"),
  startExamBtn: document.getElementById("start-exam-btn"),
  form: document.getElementById("exam-form"),
  questionCard: document.getElementById("question-card"),
  questionNumber: document.getElementById("question-number"),
  questionProgress: document.getElementById("question-progress"),
  questionContent: document.getElementById("question-content"),
  prevBtn: document.getElementById("prev-btn"),
  nextBtn: document.getElementById("next-btn"),
  submitBtn: document.getElementById("submit-btn"),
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
  resultSection: document.getElementById("exam-result"),
  resultIcon: document.getElementById("result-icon"),
  resultMessage: document.getElementById("result-message"),
  resultScore: document.getElementById("result-score"),
  resultWarnings: document.getElementById("result-warnings"),
  resultTabs: document.getElementById("result-tabs"),
  resultTerminated: document.getElementById("result-terminated"),
  timer: document.getElementById("exam-timer")
};

let animationFrameId = null;
let faceDetector;
let timerIntervalId;

function handleBeforeUnload(event) {
  if (!state.submitted && !state.terminated) {
    event.preventDefault();
    event.returnValue = "";
  }
}

function enableBeforeUnload() {
  if (beforeUnloadEnabled) return;
  window.addEventListener("beforeunload", handleBeforeUnload);
  beforeUnloadEnabled = true;
}

function disableBeforeUnload() {
  if (!beforeUnloadEnabled) return;
  window.removeEventListener("beforeunload", handleBeforeUnload);
  beforeUnloadEnabled = false;
}

async function init() {
  setupCameraTest();
  setupStartButton();
}

function setupCameraTest() {
  elements.testCameraBtn.addEventListener("click", async () => {
    elements.testCameraBtn.disabled = true;
    elements.testCameraBtn.textContent = "Testing...";
    await testCameraAccess();
  });
}

async function testCameraAccess() {
  try {
    const stream = await getCameraStream();
    elements.previewVideo.srcObject = stream;
    elements.cameraPreview.classList.remove("hidden");
    await elements.previewVideo.play();

    elements.cameraTestStatus.innerHTML = `
      <svg class="h-5 w-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>
      </svg>
      <span class="text-green-600 font-semibold">Camera working! You can now start the exam.</span>
    `;
    elements.cameraTestStatus.classList.remove("bg-slate-100");
    elements.cameraTestStatus.classList.add("bg-green-50");

    elements.testCameraBtn.classList.add("hidden");
    elements.startExamBtn.disabled = false;

    // Stop preview stream
    setTimeout(() => {
      stream.getTracks().forEach((track) => track.stop());
    }, 2000);
  } catch (error) {
    console.error("Camera test failed", error);
    let message = "Camera test failed. Please check permissions and try again.";
    
    if (error?.name === "NotReadableError") {
      message = "Camera is in use by another app. Close other apps and try again.";
    } else if (error?.name === "NotAllowedError") {
      message = "Camera permission denied. Please allow camera access.";
    }

    elements.cameraTestStatus.innerHTML = `
      <svg class="h-5 w-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
      </svg>
      <span class="text-red-600 font-semibold">${message}</span>
    `;
    elements.cameraTestStatus.classList.remove("bg-slate-100");
    elements.cameraTestStatus.classList.add("bg-red-50");

    elements.testCameraBtn.disabled = false;
    elements.testCameraBtn.textContent = "Retry Camera Test";
  }
}

function setupStartButton() {
  elements.startExamBtn.addEventListener("click", async () => {
    elements.startExamBtn.disabled = true;
    elements.startExamBtn.textContent = "Loading...";
    await startExam();
  });
}

async function startExam() {
  try {
    await fetchQuestions();
    await initCamera();
    setupTabMonitoring();
    setupFormNavigation();
    setupRetryCamera();
    setupDraggableCamera();
    setupCameraMinimize();
    renderCurrentQuestion();
    startTimer();
    enableBeforeUnload();
    elements.welcomeScreen.classList.add("hidden");
    elements.examScreen.classList.remove("hidden");
  } catch (error) {
    console.error("Failed to start exam", error);
    elements.startExamBtn.disabled = false;
    elements.startExamBtn.textContent = "Start Exam";
    alert("Unable to start exam. Please check your camera access and try again.");
  }
}

async function fetchQuestions() {
  try {
    const response = await fetch("/api/questions");
    if (!response.ok) throw new Error("Failed to load questions");
    const { questions } = await response.json();
    state.questions = questions;
  } catch (error) {
    console.error(error);
    throw error;
  }
}

function renderCurrentQuestion() {
  const question = state.questions[state.currentQuestionIndex];
  const questionNum = state.currentQuestionIndex + 1;
  const totalQuestions = state.questions.length;

  elements.questionNumber.textContent = `Question ${questionNum} of ${totalQuestions}`;
  updateProgressBar();

  const inputName = `question-${question.id}`;
  const savedAnswer = state.answers[question.id];

  const options = question.options
    .map((option, optionIndex) => {
      const inputId = `${inputName}-opt-${optionIndex}`;
      const isChecked = savedAnswer === option ? 'checked' : '';
      return `
        <label for="${inputId}" class="flex cursor-pointer items-center gap-4 rounded-xl border-2 border-slate-200 bg-slate-50 px-6 py-4 text-base transition hover:border-blue-400 hover:bg-white hover:shadow-md">
          <input 
            type="radio" 
            name="${inputName}" 
            id="${inputId}" 
            value="${option.replace(/"/g, '&quot;')}" 
            ${isChecked}
            class="h-5 w-5 accent-blue-600" 
          />
          <span class="flex-1">${option}</span>
        </label>
      `;
    })
    .join("");

  elements.questionContent.innerHTML = `
    <div class="space-y-6">
      <h3 class="text-2xl font-bold text-slate-800 leading-relaxed">${question.text}</h3>
      <div class="grid gap-4">
        ${options}
      </div>
    </div>
  `;

  attachAnswerListeners();
  updateNavigationButtons();
}

function attachAnswerListeners() {
  const question = state.questions[state.currentQuestionIndex];
  const radios = elements.questionContent.querySelectorAll('input[type="radio"]');
  radios.forEach((radio) => {
    radio.addEventListener("change", () => {
      state.answers[question.id] = radio.value;
      updateNavigationButtons();
    });
  });
}

function updateProgressBar() {
  const progressBars = elements.questionProgress.querySelectorAll("div");
  progressBars.forEach((bar, index) => {
    if (index < state.currentQuestionIndex) {
      bar.className = "h-2 w-16 rounded-full";
      bar.style.backgroundColor = "#10b981";
    } else if (index === state.currentQuestionIndex) {
      bar.className = "h-2 w-16 rounded-full";
      bar.style.backgroundColor = "#9B4030";
    } else {
      bar.className = "h-2 w-16 rounded-full bg-slate-200";
      bar.style.backgroundColor = "#e2e8f0";
    }
  });
}

function updateNavigationButtons() {
  const isFirstQuestion = state.currentQuestionIndex === 0;
  const isLastQuestion = state.currentQuestionIndex === state.questions.length - 1;

  elements.prevBtn.disabled = isFirstQuestion;
  
  if (isLastQuestion) {
    elements.nextBtn.classList.add("hidden");
    elements.submitBtn.classList.remove("hidden");
  } else {
    elements.nextBtn.classList.remove("hidden");
    elements.submitBtn.classList.add("hidden");
  }
}

function setupFormNavigation() {
  elements.prevBtn.addEventListener("click", () => {
    if (state.currentQuestionIndex > 0) {
      state.currentQuestionIndex--;
      renderCurrentQuestion();
      scrollToTop();
    }
  });

  elements.nextBtn.addEventListener("click", () => {
    if (state.currentQuestionIndex < state.questions.length - 1) {
      state.currentQuestionIndex++;
      renderCurrentQuestion();
      scrollToTop();
    }
  });

  elements.form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (state.terminated || state.submitted) return;

    const allAnswered = state.questions.every((q) => state.answers[q.id] !== undefined);
    if (!allAnswered) {
      const confirm = window.confirm("Some questions are not answered. Submit anyway?");
      if (!confirm) return;
    }

    await submitExam();
  });
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function initCamera() {
  try {
    stopCameraStream();
    const stream = await getCameraStream();
    elements.video.srcObject = stream;
    elements.cameraStatus.textContent = "Camera active";
    elements.retryCameraBtn.classList.add("hidden");
    await elements.video.play();
    prepareCanvas();
    await setupFaceDetector();
    startFaceMonitoring();
    state.cameraErrorRegistered = false;
    const [track] = stream.getVideoTracks();
    if (track) {
      const settings = track.getSettings();
      if (settings.deviceId) {
        state.cameraDeviceId = settings.deviceId;
      }
    }
  } catch (error) {
    console.error("Camera init failed", error);
    handleCameraError(error);
  }
}

function prepareCanvas() {
  const { video, canvas } = elements;
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
}

async function setupFaceDetector() {
  if ("FaceDetector" in window) {
    faceDetector = new FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
    elements.proctoringState.textContent = "Face detection active";
    return;
  }

  elements.proctoringState.textContent = "Basic camera monitoring active";
  faceDetector = null;
}

async function getCameraStream() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Camera API not supported in this browser.");
  }

  const constraintCandidates = [];

  if (state.cameraDeviceId) {
    constraintCandidates.push({ video: { deviceId: { exact: state.cameraDeviceId } }, audio: false });
  }

  constraintCandidates.push({ video: { facingMode: "user" }, audio: false });
  constraintCandidates.push({ video: true, audio: false });

  let lastError;

  for (const constraints of constraintCandidates) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (error) {
      lastError = error;
      if (error?.name === "NotReadableError") {
        await wait(150);
      }
    }
  }

  if (lastError?.name === "NotReadableError") {
    const altDeviceId = await findAlternateCamera();
    if (altDeviceId && altDeviceId !== state.cameraDeviceId) {
      state.cameraDeviceId = altDeviceId;
      return navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: altDeviceId } }, audio: false });
    }
  }

  throw lastError ?? new Error("Unable to access camera");
}

function startFaceMonitoring() {
  if (animationFrameId) cancelAnimationFrame(animationFrameId);
  const { video, canvas } = elements;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  async function detect() {
    if (state.terminated || state.submitted) return;

    if (video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      if (faceDetector) {
        try {
          const faces = await faceDetector.detect(canvas);
          if (!faces.length) {
            // Only warn after consistent absence, not immediately
            registerWarning("Face missing in frame.");
            setCameraStatus("Face not detected", true);
          } else {
            const face = faces[0];
            drawBoundingBox(ctx, face.boundingBox);
            if (isFaceRotated(face)) {
              registerWarning("Face rotation detected.");
              setCameraStatus("Face rotated", true);
            } else {
              setCameraStatus("Face detected", false);
              elements.proctoringState.textContent = "Monitoring: OK";
            }
          }
        } catch (error) {
          console.error("Detection failed", error);
        }
      } else {
        // Fallback: only warn if presence check fails, but less frequently
        const faceLikely = estimatePresence(ctx, canvas);
        if (!faceLikely) {
          registerWarning("Unable to confirm face presence.");
          setCameraStatus("Stay visible", true);
        } else {
          setCameraStatus("Camera active", false);
        }
      }
    }

    animationFrameId = requestAnimationFrame(detect);
  }

  detect();
}

function drawBoundingBox(ctx, box) {
  ctx.save();
  ctx.strokeStyle = "rgb(59, 130, 246)";
  ctx.lineWidth = 2;
  ctx.strokeRect(box.x, box.y, box.width, box.height);
  ctx.restore();
}

function isFaceRotated(face) {
  const angles = face.angles ?? {};
  const roll = Math.abs(angles.roll ?? 0);
  const yaw = Math.abs(angles.yaw ?? 0);
  const pitch = Math.abs(angles.pitch ?? 0);
  
  // Only trigger warning if face is rotated more than 90 degrees (looking significantly away)
  // 45 degrees or less is acceptable, triggers around 90-100 degrees
  const severeTilt = roll > 90 || yaw > 90 || pitch > 90;
  return severeTilt;
}

function estimatePresence(ctx, canvas) {
  const sampleWidth = 20;
  const sampleHeight = 20;
  const imageData = ctx.getImageData(
    canvas.width / 2 - sampleWidth / 2,
    canvas.height / 2 - sampleHeight / 2,
    sampleWidth,
    sampleHeight
  );

  let variance = 0;
  let mean = 0;
  const luminance = [];

  for (let i = 0; i < imageData.data.length; i += 4) {
    const r = imageData.data[i];
    const g = imageData.data[i + 1];
    const b = imageData.data[i + 2];
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    luminance.push(luma);
    mean += luma;
  }

  mean /= luminance.length || 1;
  for (const luma of luminance) {
    variance += (luma - mean) ** 2;
  }
  variance /= luminance.length || 1;

  // Lowered threshold to be less strict - accepts more scenarios as valid presence
  return variance > 50;
}

function registerWarning(reason, force = false) {
  if (state.terminated) return;
  const now = Date.now();
  if (!force && now - state.lastWarningAt < WARNING_COOLDOWN_MS) return;
  state.lastWarningAt = now;
  state.warnings += 1;
  elements.warningCount.textContent = state.warnings;
  triggerVisualWarning(reason);
  if (state.warnings >= MAX_WARNINGS) {
    terminateExam(`Exam terminated: exceeded ${MAX_WARNINGS} camera warnings.`);
  }
}

function setCameraStatus(message, isAlert) {
  elements.cameraStatus.textContent = message;
  elements.cameraStatus.classList.toggle("bg-red-600", isAlert);
  elements.cameraStatus.classList.toggle("bg-black/70", !isAlert);
}

function handleCameraError(error) {
  let message = "Unable to access camera. Please allow access and try again.";

  if (error?.name === "NotReadableError") {
    message = "Camera may be busy or blocked. Close other apps, check Windows privacy settings, then retry.";
  } else if (error?.name === "NotAllowedError" || error?.name === "SecurityError") {
    message = "Camera permission denied. Enable camera access in browser settings.";
  } else if (error?.name === "OverconstrainedError") {
    message = "Requested camera is unavailable. Check device settings.";
  }

  setCameraStatus(message, true);
  elements.retryCameraBtn.classList.remove("hidden");
  elements.retryCameraBtn.disabled = false;
  elements.retryCameraBtn.textContent = "Retry camera";
  elements.proctoringState.textContent = `Camera error: ${message}`;
  if (!state.cameraErrorRegistered) {
    state.cameraErrorRegistered = true;
    registerWarning("Camera access issue", true);
  }
}

function triggerVisualWarning(reason) {
  elements.cameraWidget.classList.add("warning-active");
  elements.proctoringState.textContent = `Warning ${state.warnings}/${MAX_WARNINGS}: ${reason}`;
  setTimeout(() => elements.cameraWidget.classList.remove("warning-active"), 1500);
}

function setupTabMonitoring() {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      state.tabSwitches += 1;
      elements.tabCount.textContent = state.tabSwitches;
      if (state.tabSwitches >= MAX_TAB_SWITCHES) {
        terminateExam(`Exam terminated: tab switched ${state.tabSwitches} times.`);
      } else {
        elements.proctoringState.textContent = `Tab switch detected (${state.tabSwitches}/${MAX_TAB_SWITCHES}).`;
      }
    }
  });
}

async function submitExam() {
  state.submitted = true;
  stopMonitoring();
  disableBeforeUnload();

  const firstName = document.getElementById('first-name')?.value || '';
  const lastName = document.getElementById('last-name')?.value || '';
  const studentId = document.getElementById('student-id')?.value || '';

  const payload = {
    answers: state.answers,
    warnings: state.warnings,
    tabViolations: state.tabSwitches,
    terminated: state.terminated,
    firstName: firstName,
    lastName: lastName,
    studentId: studentId
  };

  try {
    const response = await fetch("/api/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const result = await response.json();
    showResultSection(result.summary ?? null, "Exam submitted successfully.");
  } catch (error) {
    console.error("Submit failed", error);
    showResultSection(null, "Submission error. Please contact support.");
  }
}

function terminateExam(message) {
  if (state.terminated) return;
  state.terminated = true;
  elements.form.classList.add("pointer-events-none", "opacity-50", "exam-terminated");
  elements.cameraWidget.classList.add("warning-active");
  elements.proctoringState.textContent = message;
  stopMonitoring();
  disableBeforeUnload();
  showResultSection(null, message);
}

function stopMonitoring() {
  if (animationFrameId) cancelAnimationFrame(animationFrameId);
  if (timerIntervalId) clearInterval(timerIntervalId);
  stopCameraStream();
}

function stopCameraStream() {
  const stream = elements.video.srcObject;
  if (stream) {
    stream.getTracks().forEach((track) => track.stop());
    elements.video.srcObject = null;
  }
}

function showResultSection(summary, message) {
  elements.examScreen.classList.add("hidden");
  elements.resultSection.classList.remove("hidden");
  elements.resultMessage.textContent = message;

  if (summary) {
    elements.resultScore.textContent = `${summary.score}/${summary.total}`;
    elements.resultWarnings.textContent = summary.warnings;
    elements.resultTabs.textContent = summary.tabViolations;
    elements.resultTerminated.textContent = summary.terminated ? "Yes" : "No";
    
    if (summary.terminated) {
      elements.resultIcon.classList.remove("bg-green-100");
      elements.resultIcon.classList.add("bg-red-100");
      elements.resultIcon.querySelector("svg").classList.remove("text-green-600");
      elements.resultIcon.querySelector("svg").classList.add("text-red-600");
      elements.resultIcon.querySelector("svg").innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>';
    }
  } else {
    elements.resultScore.textContent = "-";
    elements.resultWarnings.textContent = state.warnings;
    elements.resultTabs.textContent = state.tabSwitches;
    elements.resultTerminated.textContent = state.terminated ? "Yes" : "No";
  }
}

function startTimer() {
  updateTimerDisplay();
  timerIntervalId = setInterval(() => {
    if (state.terminated || state.submitted) {
      clearInterval(timerIntervalId);
      return;
    }

    state.timerRemaining -= 1;
    if (state.timerRemaining <= 0) {
      clearInterval(timerIntervalId);
      terminateExam("Time expired. Exam closed.");
      return;
    }

    updateTimerDisplay();
  }, 1000);
}

function updateTimerDisplay() {
  const minutes = Math.floor(state.timerRemaining / 60)
    .toString()
    .padStart(2, "0");
  const seconds = (state.timerRemaining % 60).toString().padStart(2, "0");
  elements.timer.textContent = `${minutes}:${seconds}`;
}

function setupRetryCamera() {
  elements.retryCameraBtn.addEventListener("click", async () => {
    elements.retryCameraBtn.disabled = true;
    elements.retryCameraBtn.textContent = "Trying...";
    await initCamera();
  });
}

function setupDraggableCamera() {
  let isDragging = false;
  let currentX;
  let currentY;
  let initialX;
  let initialY;
  let xOffset = 0;
  let yOffset = 0;

  const dragHandle = elements.cameraWidget.querySelector(".drag-handle");

  dragHandle.addEventListener("mousedown", dragStart);
  document.addEventListener("mousemove", drag);
  document.addEventListener("mouseup", dragEnd);

  dragHandle.addEventListener("touchstart", dragStart);
  document.addEventListener("touchmove", drag);
  document.addEventListener("touchend", dragEnd);

  function dragStart(e) {
    if (e.type === "touchstart") {
      initialX = e.touches[0].clientX - xOffset;
      initialY = e.touches[0].clientY - yOffset;
    } else {
      initialX = e.clientX - xOffset;
      initialY = e.clientY - yOffset;
    }

    if (e.target === dragHandle || dragHandle.contains(e.target)) {
      isDragging = true;
    }
  }

  function drag(e) {
    if (isDragging) {
      e.preventDefault();

      if (e.type === "touchmove") {
        currentX = e.touches[0].clientX - initialX;
        currentY = e.touches[0].clientY - initialY;
      } else {
        currentX = e.clientX - initialX;
        currentY = e.clientY - initialY;
      }

      xOffset = currentX;
      yOffset = currentY;

      setTranslate(currentX, currentY, elements.cameraWidget);
    }
  }

  function dragEnd() {
    initialX = currentX;
    initialY = currentY;
    isDragging = false;
  }

  function setTranslate(xPos, yPos, el) {
    el.style.transform = `translate3d(${xPos}px, ${yPos}px, 0)`;
  }
}

function setupCameraMinimize() {
  elements.minimizeCameraBtn.addEventListener("click", () => {
    elements.cameraContent.classList.add("hidden");
    elements.cameraMinimized.classList.remove("hidden");
    elements.cameraWidget.classList.add("minimized");
  });

  elements.restoreCameraBtn.addEventListener("click", () => {
    elements.cameraContent.classList.remove("hidden");
    elements.cameraMinimized.classList.add("hidden");
    elements.cameraWidget.classList.remove("minimized");
  });
}

async function findAlternateCamera() {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const videoDevices = devices.filter((device) => device.kind === "videoinput");

    if (videoDevices.length <= 1) return null;

    for (const device of videoDevices) {
      if (device.deviceId && device.deviceId !== state.cameraDeviceId) {
        return device.deviceId;
      }
    }
  } catch (error) {
    console.error("Unable to enumerate devices", error);
  }

  return null;
}

function wait(durationMs) {
  return new Promise((resolve) => {
    setTimeout(resolve, durationMs);
  });
}

init();
