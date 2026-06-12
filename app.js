(() => {
  const SCORE_CORRECT = 4;
  const SCORE_WRONG = -1;
  const QUESTIONS_TOTAL = 100;
  const EACH_SECTION = 25;
  const TEST_MINUTES = 120;

  // Your question arrays are expected as globals from your JS files.
  const banks = {
    math: { label: 'Maths', questions: (typeof mathQuestions !== 'undefined' ? mathQuestions : []) },
    hpgk: { label: 'HP GK & GS', questions: (typeof hpGKQuestions !== 'undefined' ? hpGKQuestions : []) },
    chemistry: { label: 'Chemistry', questions: (typeof chemistryQuestions !== 'undefined' ? chemistryQuestions : []) },
    physics: { label: 'Physics', questions: (typeof physicsQuestions !== 'undefined' ? physicsQuestions : []) },
  };

  // UI
  const screenStart = document.getElementById('screenStart');
  const screenTest = document.getElementById('screenTest');
  const screenResult = document.getElementById('screenResult');

  const btnStart = document.getElementById('btnStart');
  const btnPrev = document.getElementById('btnPrev');
  const btnNext = document.getElementById('btnNext');
  const btnClear = document.getElementById('btnClear');
  const btnSubmit = document.getElementById('btnSubmit');

  const timerEl = document.getElementById('timer');
  const questionTextEl = document.getElementById('questionText');
  const optionsForm = document.getElementById('optionsForm');

  const sectionTag = document.getElementById('sectionTag');
  const progressText = document.getElementById('progressText');

  const finalScoreEl = document.getElementById('finalScore');
  const attemptedCountEl = document.getElementById('attemptedCount');
  const correctCountEl = document.getElementById('correctCount');
  const wrongCountEl = document.getElementById('wrongCount');

  const scoreMathEl = document.getElementById('scoreMath');
  const scoreGKEl = document.getElementById('scoreGK');
  const scoreChemEl = document.getElementById('scoreChem');
  const scorePhyEl = document.getElementById('scorePhy');

  // State
  let allQuestions = []; // { sectionKey, sectionLabel, question, options, answer }
  let currentIndex = 0;
  let selected = []; // selected option index or null
  let timerInterval = null;
  let remainingMs = TEST_MINUTES * 60 * 1000;
  let finished = false;

  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  function formatTime(ms) {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    const pad = (n) => String(n).padStart(2, '0');
    // Keep HH:MM:SS
    return `${pad(h)}:${pad(m)}:${pad(s)}`;
  }

  function pickQuestionsForSection(sectionKey) {
    const bank = banks[sectionKey];
    const pool = Array.isArray(bank.questions) ? bank.questions : [];

    if (pool.length < EACH_SECTION) {
      // Still continue using what we have, but cap the section size.
      // This avoids hard-crashing if your bank is not yet 25.
      console.warn(`[${sectionKey}] Not enough questions. Have ${pool.length}, need ${EACH_SECTION}. Using ${pool.length}.`);
    }

    const count = Math.min(EACH_SECTION, pool.length);
    return shuffle(pool).slice(0, count).map(q => ({
      sectionKey,
      sectionLabel: bank.label,
      question: q.question,
      options: q.options,
      answer: q.answer,
    }));
  }

  function buildTest() {
    finished = false;
    remainingMs = TEST_MINUTES * 60 * 1000;
    currentIndex = 0;
    selected = [];

    const picked = [
      ...pickQuestionsForSection('math'),
      ...pickQuestionsForSection('hpgk'),
      ...pickQuestionsForSection('chemistry'),
      ...pickQuestionsForSection('physics'),
    ];

    // If banks are incomplete, total may be < 100. We still run whatever we have.
    allQuestions = shuffle(picked);

    // If we accidentally exceed total due to inconsistent banks, cut.
    if (allQuestions.length > QUESTIONS_TOTAL) {
      allQuestions = allQuestions.slice(0, QUESTIONS_TOTAL);
    }

    selected = new Array(allQuestions.length).fill(null);
  }

  function renderQuestion() {
    const q = allQuestions[currentIndex];

    sectionTag.textContent = q.sectionLabel;
    progressText.textContent = `Question ${currentIndex + 1} of ${allQuestions.length}`;

    questionTextEl.textContent = q.question;

    optionsForm.innerHTML = '';

    const currentSelected = selected[currentIndex];

    q.options.forEach((opt, idx) => {
      const id = `opt_${currentIndex}_${idx}`;

      const wrapper = document.createElement('label');
      wrapper.className = 'option';
      wrapper.setAttribute('for', id);

      const input = document.createElement('input');
      input.type = 'radio';
      input.name = `q_${currentIndex}`;
      input.id = id;
      input.value = String(idx);
      input.checked = currentSelected === idx;
      input.addEventListener('change', () => {
        selected[currentIndex] = idx;
      });

      const text = document.createElement('div');
      text.className = 'optText';
      text.textContent = opt;

      wrapper.appendChild(input);
      wrapper.appendChild(text);

      optionsForm.appendChild(wrapper);
    });

    btnPrev.disabled = currentIndex === 0;
    btnNext.textContent = currentIndex === allQuestions.length - 1 ? 'Next' : 'Next';
  }

  function clearSelection() {
    selected[currentIndex] = null;
    renderQuestion();
  }

  function nextQuestion() {
    if (finished) return;
    if (currentIndex < allQuestions.length - 1) {
      currentIndex++;
      renderQuestion();
    }
  }

  function prevQuestion() {
    if (finished) return;
    if (currentIndex > 0) {
      currentIndex--;
      renderQuestion();
    }
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function startTimer() {
    stopTimer();
    timerEl.textContent = formatTime(remainingMs);

    timerInterval = setInterval(() => {
      remainingMs -= 250;
      timerEl.textContent = formatTime(remainingMs);

      if (remainingMs <= 0) {
        stopTimer();
        finishTest();
      }
    }, 250);
  }

  function computeScores() {
    const correct = { total: 0, bySection: { math: 0, hpgk: 0, chemistry: 0, physics: 0 } };
    const wrong = { total: 0, bySection: { math: 0, hpgk: 0, chemistry: 0, physics: 0 } };

    let totalScore = 0;

    for (let i = 0; i < allQuestions.length; i++) {
      const q = allQuestions[i];
      const sel = selected[i];
      if (sel === null) continue;

      const chosenValue = q.options[sel];
      const isCorrect = chosenValue === q.answer;
      if (isCorrect) {
        totalScore += SCORE_CORRECT;
        correct.total++;
        correct.bySection[q.sectionKey] += SCORE_CORRECT;
      } else {
        totalScore += SCORE_WRONG;
        wrong.total++;
        wrong.bySection[q.sectionKey] += SCORE_WRONG;
      }
    }

    // Section totals
    const sectionScore = {
      math: 0,
      hpgk: 0,
      chemistry: 0,
      physics: 0,
    };

    for (const key of Object.keys(sectionScore)) {
      sectionScore[key] = (correct.bySection[key] || 0) + (wrong.bySection[key] || 0);
    }

    const attempted = correct.total + wrong.total;

    return {
      totalScore,
      attempted,
      correct: correct.total,
      wrong: wrong.total,
      sectionScore,
    };
  }

  function finishTest() {
    if (finished) return;
    finished = true;
    stopTimer();

    const { totalScore, attempted, correct, wrong, sectionScore } = computeScores();

    // Fill results
    finalScoreEl.textContent = String(totalScore);
    attemptedCountEl.textContent = String(attempted);
    correctCountEl.textContent = String(correct);
    wrongCountEl.textContent = String(wrong);

    scoreMathEl.textContent = String(sectionScore.math);
    scoreGKEl.textContent = String(sectionScore.hpgk);
    scoreChemEl.textContent = String(sectionScore.chemistry);
    scorePhyEl.textContent = String(sectionScore.physics);

    screenStart.classList.add('hidden');
    screenTest.classList.add('hidden');
    screenResult.classList.remove('hidden');
  }

  function restart() {
    stopTimer();
    screenResult.classList.add('hidden');
    screenTest.classList.add('hidden');
    screenStart.classList.remove('hidden');
  }

  // Events
  btnStart.addEventListener('click', () => {
    buildTest();
    screenStart.classList.add('hidden');
    screenResult.classList.add('hidden');
    screenTest.classList.remove('hidden');

    renderQuestion();
    startTimer();
  });

  btnPrev.addEventListener('click', prevQuestion);
  btnNext.addEventListener('click', nextQuestion);
  btnClear.addEventListener('click', clearSelection);
  btnSubmit.addEventListener('click', finishTest);

  document.getElementById('btnRestart').addEventListener('click', () => {
    restart();
  });

  // Initial
  restart();
})();

