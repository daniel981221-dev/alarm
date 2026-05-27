/**
 * Aether Time - Premium Windows Alarm Application Engine
 * Core Logic: Clock, Alarms, Timer, Stopwatch, Sound Synthesizer, Web Notifications
 */

document.addEventListener('DOMContentLoaded', () => {
  // Initialize Lucide Icons
  lucide.createIcons();

  // --- STATE SYSTEM ---
  let state = {
    alarms: JSON.parse(localStorage.getItem('aether_alarms')) || [],
    worldClocks: JSON.parse(localStorage.getItem('aether_world_clocks')) || [
      { id: '1', zone: 'America/New_York', city: '뉴욕 (미국)' },
      { id: '2', zone: 'Europe/London', city: '런던 (영국)' }
    ],
    activeAlarm: null, // Alarm currently ringing
    snoozedAlarms: {}, // Mapping of alarmId -> Timeout reference or Snooze expiration
    
    // Timer State
    timer: {
      intervalId: null,
      totalSeconds: 0,
      remainingSeconds: 0,
      status: 'idle', // 'idle', 'running', 'paused'
    },
    
    // Stopwatch State
    stopwatch: {
      animationFrameId: null,
      startTime: 0,
      elapsedTime: 0,
      status: 'idle', // 'idle', 'running', 'paused'
      laps: [],
    }
  };

  // --- AUDIO SYNTHESIZER ENGINE ---
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.oscNode = null;
      this.gainNode = null;
      this.soundLoopId = null;
      this.isPlaying = false;
      this.currentType = 'melodic';
    }

    initCtx() {
      if (!this.ctx) {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }

    // Play a continuous synthesized looping sound
    startAlarm(type = 'melodic') {
      this.initCtx();
      if (this.isPlaying) this.stop();
      
      this.isPlaying = true;
      this.currentType = type;
      
      let step = 0;
      const playStep = () => {
        if (!this.isPlaying) return;
        
        const now = this.ctx.currentTime;
        const mainGain = this.ctx.createGain();
        mainGain.connect(this.ctx.destination);
        
        if (type === 'classic') {
          // Classic dual-tone beep
          const osc1 = this.ctx.createOscillator();
          const osc2 = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          
          osc1.type = 'square';
          osc2.type = 'square';
          osc1.frequency.setValueAtTime(880, now); // A5
          osc2.frequency.setValueAtTime(440, now); // A4
          
          gain.gain.setValueAtTime(0, now);
          gain.gain.linearRampToValueAtTime(0.12, now + 0.05);
          gain.gain.setValueAtTime(0.12, now + 0.25);
          gain.gain.linearRampToValueAtTime(0, now + 0.3);
          
          osc1.connect(gain);
          osc2.connect(gain);
          gain.connect(mainGain);
          
          osc1.start(now);
          osc2.start(now);
          osc1.stop(now + 0.35);
          osc2.stop(now + 0.35);
          
          this.soundLoopId = setTimeout(playStep, 600);
        }
        else if (type === 'chime') {
          // Soft crystalline chime bells
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          
          osc.type = 'sine';
          // Ringing frequencies (swept high notes)
          const freqs = [1200, 1500, 1800];
          const freq = freqs[step % freqs.length];
          osc.frequency.setValueAtTime(freq, now);
          
          gain.gain.setValueAtTime(0, now);
          gain.gain.linearRampToValueAtTime(0.18, now + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
          
          osc.connect(gain);
          gain.connect(mainGain);
          
          osc.start(now);
          osc.stop(now + 0.9);
          
          step++;
          this.soundLoopId = setTimeout(playStep, 1000);
        }
        else if (type === 'alert') {
          // Synthesized digital siren alert
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(440, now);
          osc.frequency.linearRampToValueAtTime(880, now + 0.15);
          osc.frequency.linearRampToValueAtTime(440, now + 0.3);
          
          gain.gain.setValueAtTime(0, now);
          gain.gain.linearRampToValueAtTime(0.1, now + 0.05);
          gain.gain.linearRampToValueAtTime(0.1, now + 0.25);
          gain.gain.linearRampToValueAtTime(0, now + 0.3);
          
          osc.connect(gain);
          gain.connect(mainGain);
          
          osc.start(now);
          osc.stop(now + 0.35);
          
          this.soundLoopId = setTimeout(playStep, 450);
        }
        else {
          // 'melodic' rising warm chords (Default)
          const notes = [261.63, 329.63, 392.00, 523.25]; // C4, E4, G4, C5 chords
          const note = notes[step % notes.length];
          
          const osc1 = this.ctx.createOscillator();
          const osc2 = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          
          osc1.type = 'triangle';
          osc2.type = 'sine';
          
          osc1.frequency.setValueAtTime(note, now);
          osc2.frequency.setValueAtTime(note * 1.5, now); // perfect fifth overlay
          
          gain.gain.setValueAtTime(0, now);
          gain.gain.linearRampToValueAtTime(0.2, now + 0.1);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
          
          osc1.connect(gain);
          osc2.connect(gain);
          gain.connect(mainGain);
          
          osc1.start(now);
          osc2.start(now);
          osc1.stop(now + 0.5);
          osc2.stop(now + 0.5);
          
          step++;
          this.soundLoopId = setTimeout(playStep, step % 4 === 0 ? 900 : 350);
        }
      };
      
      playStep();
    }

    // Play a single 2-second preview of a tone
    playPreview(type, onEnded) {
      this.initCtx();
      this.stop();
      this.isPlaying = true;
      
      const now = this.ctx.currentTime;
      const mainGain = this.ctx.createGain();
      mainGain.connect(this.ctx.destination);
      
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      
      if (type === 'classic') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(880, now);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.12, now + 0.05);
        gain.gain.setValueAtTime(0.12, now + 0.4);
        gain.gain.linearRampToValueAtTime(0, now + 0.5);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 0.6);
      } 
      else if (type === 'chime') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1500, now);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.2, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 1.3);
      }
      else if (type === 'alert') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.linearRampToValueAtTime(880, now + 0.3);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.1, now + 0.05);
        gain.gain.linearRampToValueAtTime(0.1, now + 0.35);
        gain.gain.linearRampToValueAtTime(0, now + 0.45);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 0.5);
      }
      else { // melodic
        osc.type = 'triangle';
        osc2.type = 'sine';
        osc.frequency.setValueAtTime(329.63, now); // E4
        osc2.frequency.setValueAtTime(493.88, now); // B4
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.2, now + 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
        osc.connect(gain);
        osc2.connect(gain);
        osc.start(now);
        osc2.start(now);
        osc.stop(now + 1.3);
        osc2.stop(now + 1.3);
      }
      
      gain.connect(mainGain);
      
      this.soundLoopId = setTimeout(() => {
        this.stop();
        if (onEnded) onEnded();
      }, 1500);
    }

    stop() {
      this.isPlaying = false;
      if (this.soundLoopId) {
        clearTimeout(this.soundLoopId);
        this.soundLoopId = null;
      }
    }
  }

  const audioEngine = new SoundEngine();

  // --- REQUEST NOTIFICATION PERMISSIONS ---
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }

  function triggerSystemNotification(title, body) {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, {
        body: body,
        icon: 'https://cdn-icons-png.flaticon.com/512/1827/1827379.png',
        silent: true // Synthetic audio covers the alert sound
      });
    }
  }

  // --- NAVIGATION CONTROLLER ---
  const navItems = document.querySelectorAll('.nav-item');
  const tabPanels = document.querySelectorAll('.tab-panel');
  const pageTitle = document.getElementById('page-title');
  const pageSubtitle = document.getElementById('page-subtitle');
  
  const tabMetadata = {
    'clock-tab': { title: '대시보드', subtitle: '현재 시간 및 오늘 예약된 알람 상태를 확인합니다.' },
    'alarm-tab': { title: '알람 관리', subtitle: '소중한 스케줄을 위한 알람을 추가하고 제어합니다.' },
    'timer-tab': { title: '타이머', subtitle: '업무 집중도 또는 조리 시간 등을 위한 카운트다운을 설정합니다.' },
    'stopwatch-tab': { title: '정밀 스톱워치', subtitle: '밀리초 단위의 정밀한 시간 계측 및 기록 기능입니다.' }
  };

  navItems.forEach(item => {
    item.addEventListener('click', () => {
      const targetTab = item.getAttribute('data-tab');
      
      navItems.forEach(nav => nav.classList.remove('active'));
      tabPanels.forEach(panel => panel.classList.remove('active'));
      
      item.classList.add('active');
      const panel = document.getElementById(targetTab);
      if (panel) panel.classList.add('active');
      
      // Update header
      const meta = tabMetadata[targetTab];
      if (meta) {
        pageTitle.innerText = meta.title;
        pageSubtitle.innerText = meta.subtitle;
      }
    });
  });

  // --- CLOCK & WORLD CLOCK LOGIC ---
  const elMiniTime = document.getElementById('mini-time');
  const elAnalogHour = document.getElementById('analog-hour');
  const elAnalogMinute = document.getElementById('analog-minute');
  const elAnalogSecond = document.getElementById('analog-second');
  const elDigitalTime = document.getElementById('clock-digital-time');
  const elDigitalPeriod = document.getElementById('clock-digital-period');
  const elDateDisplay = document.getElementById('clock-date-display');
  const elWorldContainer = document.getElementById('world-clock-container');
  const activeAlarmCountEl = document.getElementById('active-alarm-count');
  const statusBellIcon = document.getElementById('status-bell-icon');

  function updateClock() {
    const now = new Date();
    
    // Format Digital Clock (12-hour format with seconds)
    let hours = now.getHours();
    const period = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12; // 0 should be 12
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    const hoursStr = String(hours).padStart(2, '0');
    
    elDigitalTime.innerText = `${hoursStr}:${minutes}:${seconds}`;
    elDigitalPeriod.innerText = period;
    elMiniTime.innerText = `${hoursStr}:${minutes}:${seconds} ${period}`;
    
    // Date Display
    const dateOptions = { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' };
    elDateDisplay.innerText = now.toLocaleDateString('ko-KR', dateOptions);
    
    // Analog Clock Rotations
    const secRatio = now.getSeconds() / 60;
    const minRatio = (secRatio + now.getMinutes()) / 60;
    const hourRatio = (minRatio + now.getHours()) / 12;
    
    elAnalogSecond.style.transform = `translateX(-50%) rotate(${secRatio * 360}deg)`;
    elAnalogMinute.style.transform = `translateX(-50%) rotate(${minRatio * 360}deg)`;
    elAnalogHour.style.transform = `translateX(-50%) rotate(${hourRatio * 360}deg)`;
    
    // Update World Clocks
    updateWorldClocks();
    
    // Check Alarms
    checkAlarms(now);
  }

  function updateWorldClocks() {
    const now = new Date();
    elWorldContainer.innerHTML = '';
    
    state.worldClocks.forEach(clock => {
      try {
        const options = {
          timeZone: clock.zone,
          hour: '2-digit',
          minute: '2-digit',
          hour12: true
        };
        const worldTimeStr = now.toLocaleTimeString('ko-KR', options);
        
        // Calculate offset hours relative to local system
        const localTimeAtZone = new Date(now.toLocaleString('en-US', { timeZone: clock.zone }));
        const currentLocal = new Date(now.toLocaleString('en-US'));
        const diffHrs = Math.round((localTimeAtZone - currentLocal) / (1000 * 60 * 60));
        
        let diffStr = '';
        if (diffHrs === 0) {
          diffStr = '시차 없음';
        } else {
          const sign = diffHrs > 0 ? '+' : '';
          diffStr = `${sign}${diffHrs}시간`;
        }
        
        // Determine "Yesterday", "Today", or "Tomorrow"
        const localDateAtZone = localTimeAtZone.getDate();
        const currentLocalDate = currentLocal.getDate();
        let dayPrefix = '오늘';
        if (localDateAtZone < currentLocalDate) dayPrefix = '어제';
        else if (localDateAtZone > currentLocalDate) dayPrefix = '내일';
        
        const card = document.createElement('div');
        card.className = 'glass-card world-clock-card';
        card.innerHTML = `
          <div class="world-clock-info">
            <h4>${clock.city}</h4>
            <p class="timezone-diff">${dayPrefix}, ${diffStr}</p>
          </div>
          <div class="world-clock-time">${worldTimeStr}</div>
          <button class="btn-delete-world" data-id="${clock.id}" style="position:absolute; top: 8px; right: 8px; font-size:0.75rem; color:var(--text-dim); cursor:pointer; background:none;">
            <i data-lucide="trash-2" style="width:14px; height:14px;"></i>
          </button>
        `;
        
        elWorldContainer.appendChild(card);
      } catch (err) {
        console.error("Invalid Timezone Zone: ", clock.zone, err);
      }
    });
    
    lucide.createIcons();
    
    // Add delete listeners
    document.querySelectorAll('.btn-delete-world').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-id');
        state.worldClocks = state.worldClocks.filter(wc => wc.id !== id);
        localStorage.setItem('aether_world_clocks', JSON.stringify(state.worldClocks));
        updateWorldClocks();
      });
    });
  }

  // --- ALARMS LISTENER & MANAGEMENT ---
  const elAlarmsList = document.getElementById('alarms-list-container');
  const elAlarmsEmptyState = document.getElementById('alarms-empty-state');
  const elSummaryList = document.getElementById('today-summary-list');
  const modalAddAlarm = document.getElementById('add-alarm-modal');
  const btnCloseAlarmModal = document.getElementById('btn-close-alarm-modal');
  const btnCancelAlarmModal = document.getElementById('btn-cancel-alarm-modal');
  const btnSaveAlarm = document.getElementById('btn-save-alarm');
  const btnPreviewSound = document.getElementById('btn-preview-sound');
  const previewIcon = document.getElementById('btn-preview-icon');
  
  // Open modal buttons
  document.querySelectorAll('.btn-add-alarm-trigger').forEach(btn => {
    btn.addEventListener('click', () => {
      openAlarmModal();
    });
  });

  btnCloseAlarmModal.addEventListener('click', () => closeAlarmModal());
  btnCancelAlarmModal.addEventListener('click', () => closeAlarmModal());

  function openAlarmModal() {
    // Set default values in modal inputs
    const now = new Date();
    let defaultHour = now.getHours();
    const period = defaultHour >= 12 ? 'PM' : 'AM';
    defaultHour = defaultHour % 12;
    defaultHour = defaultHour ? defaultHour : 12;
    
    document.getElementById('alarm-hour').value = String(defaultHour);
    
    // Generate minutes options
    const selectMin = document.getElementById('alarm-minute');
    selectMin.innerHTML = '';
    for(let m = 0; m < 60; m++) {
      const opt = document.createElement('option');
      opt.value = String(m).padStart(2, '0');
      opt.innerText = String(m).padStart(2, '0');
      selectMin.appendChild(opt);
    }
    selectMin.value = String(now.getMinutes()).padStart(2, '0');
    document.getElementById('alarm-period').value = period;
    
    // Default form details
    document.getElementById('alarm-label').value = '알람';
    document.getElementById('alarm-sound').value = 'melodic';
    document.getElementById('alarm-snooze').value = '10';
    
    // Uncheck repeat checkboxes
    document.querySelectorAll('input[name="repeat-days"]').forEach(cb => {
      cb.checked = false;
    });

    modalAddAlarm.classList.add('active');
  }

  function closeAlarmModal() {
    audioEngine.stop();
    previewIcon.setAttribute('data-lucide', 'play');
    lucide.createIcons();
    modalAddAlarm.classList.remove('active');
  }

  // Preview Sound Button Toggle
  let isSoundPreviewing = false;
  btnPreviewSound.addEventListener('click', () => {
    const selectedSound = document.getElementById('alarm-sound').value;
    if (isSoundPreviewing) {
      audioEngine.stop();
      previewIcon.setAttribute('data-lucide', 'play');
      lucide.createIcons();
      isSoundPreviewing = false;
    } else {
      isSoundPreviewing = true;
      previewIcon.setAttribute('data-lucide', 'square');
      lucide.createIcons();
      audioEngine.playPreview(selectedSound, () => {
        previewIcon.setAttribute('data-lucide', 'play');
        lucide.createIcons();
        isSoundPreviewing = false;
      });
    }
  });

  // Save Alarm
  btnSaveAlarm.addEventListener('click', () => {
    const rawHour = parseInt(document.getElementById('alarm-hour').value);
    const minute = document.getElementById('alarm-minute').value;
    const period = document.getElementById('alarm-period').value;
    const label = document.getElementById('alarm-label').value.trim() || '알람';
    const sound = document.getElementById('alarm-sound').value;
    const snooze = parseInt(document.getElementById('alarm-snooze').value);
    
    // Selected Days Repeat
    const repeatDays = [];
    document.querySelectorAll('input[name="repeat-days"]:checked').forEach(cb => {
      repeatDays.push(parseInt(cb.value));
    });

    // Translate to 24 hour standard for internal engine
    let hour24 = rawHour;
    if (period === 'PM' && rawHour !== 12) hour24 += 12;
    if (period === 'AM' && rawHour === 12) hour24 = 0;

    const newAlarm = {
      id: 'alarm_' + Date.now(),
      hour: hour24,
      minute: parseInt(minute),
      period: period,
      rawHour: rawHour,
      label: label,
      sound: sound,
      snooze: snooze,
      repeatDays: repeatDays, // Empty implies single alert (turns off afterward)
      active: true
    };

    state.alarms.push(newAlarm);
    localStorage.setItem('aether_alarms', JSON.stringify(state.alarms));
    
    closeAlarmModal();
    renderAlarms();
    updateActiveAlarmCount();
  });

  function renderAlarms() {
    // Clear list
    const alarmItems = elAlarmsList.querySelectorAll('.alarm-card');
    alarmItems.forEach(el => el.remove());
    
    if (state.alarms.length === 0) {
      elAlarmsEmptyState.style.display = 'flex';
      elSummaryList.innerHTML = `
        <div class="empty-state">
          <i data-lucide="calendar-check"></i>
          <p>오늘 예정된 알람이 없습니다.</p>
        </div>
      `;
      lucide.createIcons();
      return;
    }

    elAlarmsEmptyState.style.display = 'none';
    
    // Sort alarms chronologically (by hour and minute)
    state.alarms.sort((a, b) => {
      if (a.hour !== b.hour) return a.hour - b.hour;
      return a.minute - b.minute;
    });

    // Populate Lists
    elSummaryList.innerHTML = '';
    const dayNames = ['일', '월', '화', '수', '목', '금', '토'];

    state.alarms.forEach(alarm => {
      // Days display text
      let repeatStr = '한 번만 울림';
      if (alarm.repeatDays.length === 7) {
        repeatStr = '매일';
      } else if (alarm.repeatDays.length > 0) {
        repeatStr = '매주 ' + alarm.repeatDays.map(d => dayNames[d]).join(', ');
      }

      // 12-hour formatted numbers
      const formattedTime = `${String(alarm.rawHour).padStart(2, '0')}:${String(alarm.minute).padStart(2, '0')}`;
      
      // Card creation
      const card = document.createElement('div');
      card.className = `glass-card alarm-card ${alarm.active ? '' : 'off'}`;
      card.id = alarm.id;
      
      card.innerHTML = `
        <div class="alarm-card-header">
          <div class="alarm-card-info">
            <span class="alarm-card-label">${alarm.label}</span>
            <span class="alarm-card-days">${repeatStr}</span>
          </div>
          <label class="switch">
            <input type="checkbox" class="alarm-toggle" data-id="${alarm.id}" ${alarm.active ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
        </div>
        <div class="alarm-card-time-wrapper">
          <span class="alarm-card-time">${formattedTime}</span>
          <span class="alarm-card-period">${alarm.period}</span>
        </div>
        <div class="alarm-card-footer">
          <div class="alarm-card-meta">
            <i data-lucide="music"></i>
            <span>${getSoundDisplayName(alarm.sound)}</span>
          </div>
          <div class="alarm-card-actions">
            <button class="btn btn-secondary btn-sm btn-delete-alarm" data-id="${alarm.id}">삭제</button>
          </div>
        </div>
      `;

      elAlarmsList.appendChild(card);

      // Populate Today Summary Card if alarm is active today (or scheduled)
      if (alarm.active) {
        const now = new Date();
        const currentDay = now.getDay();
        const matchesDay = alarm.repeatDays.length === 0 || alarm.repeatDays.includes(currentDay);
        
        if (matchesDay) {
          const summaryItem = document.createElement('div');
          summaryItem.className = 'summary-item';
          summaryItem.innerHTML = `
            <span class="summary-item-time">[${alarm.period} ${formattedTime}]</span>
            <span class="summary-item-label">${alarm.label}</span>
          `;
          elSummaryList.appendChild(summaryItem);
        }
      }
    });

    if (elSummaryList.children.length === 0) {
      elSummaryList.innerHTML = `
        <div class="empty-state">
          <i data-lucide="calendar-check"></i>
          <p>오늘 예정된 알람이 없습니다.</p>
        </div>
      `;
    }

    lucide.createIcons();

    // Event listener mappings
    document.querySelectorAll('.alarm-toggle').forEach(chk => {
      chk.addEventListener('change', (e) => {
        const id = e.target.getAttribute('data-id');
        const targetAlarm = state.alarms.find(a => a.id === id);
        if (targetAlarm) {
          targetAlarm.active = e.target.checked;
          localStorage.setItem('aether_alarms', JSON.stringify(state.alarms));
          
          const cardEl = document.getElementById(id);
          if (cardEl) {
            if (targetAlarm.active) cardEl.classList.remove('off');
            else cardEl.classList.add('off');
          }
          
          updateActiveAlarmCount();
          renderAlarms(); // Rerender summary cards
        }
      });
    });

    document.querySelectorAll('.btn-delete-alarm').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.target.getAttribute('data-id');
        state.alarms = state.alarms.filter(a => a.id !== id);
        localStorage.setItem('aether_alarms', JSON.stringify(state.alarms));
        
        // Remove from snoozed
        if (state.snoozedAlarms[id]) {
          clearTimeout(state.snoozedAlarms[id]);
          delete state.snoozedAlarms[id];
        }

        renderAlarms();
        updateActiveAlarmCount();
      });
    });
  }

  function getSoundDisplayName(sound) {
    const names = {
      'melodic': '멜로디',
      'classic': '클래식 경고',
      'chime': '차임벨',
      'alert': '디지털 알람'
    };
    return names[sound] || '멜로디';
  }

  function updateActiveAlarmCount() {
    const activeCount = state.alarms.filter(a => a.active).length;
    if (activeCount > 0) {
      activeAlarmCountEl.innerText = `${activeCount}개 알람 켜짐`;
      statusBellIcon.classList.add('bell-active');
    } else {
      activeAlarmCountEl.innerText = '활성 알람 없음';
      statusBellIcon.classList.remove('bell-active');
    }
  }

  // --- ALARM CHECKS ENGINE ---
  let lastCheckedMinute = -1;

  function checkAlarms(now) {
    const currentMin = now.getMinutes();
    const currentHour = now.getHours();
    const currentDay = now.getDay();
    const currentSec = now.getSeconds();

    // Prevent multi-triggering in the exact same minute
    if (currentMin === lastCheckedMinute && currentSec < 59) return;
    
    // Reset minute tracking on new minute
    if (currentSec === 0) {
      lastCheckedMinute = currentMin;
    } else if (lastCheckedMinute === -1) {
      // Initialize first check
      lastCheckedMinute = currentMin;
    }

    state.alarms.forEach(alarm => {
      if (!alarm.active) return;

      // Check standard time match
      const timeMatch = (alarm.hour === currentHour && alarm.minute === currentMin && currentSec === 0);
      
      // Check repeat day match
      const dayMatch = alarm.repeatDays.length === 0 || alarm.repeatDays.includes(currentDay);

      if (timeMatch && dayMatch) {
        triggerAlarm(alarm);
      }
    });

    // Check Snoozed Alarms expirations
    const nowTime = Date.now();
    Object.keys(state.snoozedAlarms).forEach(alarmId => {
      const expiration = state.snoozedAlarms[alarmId];
      if (typeof expiration === 'number' && nowTime >= expiration) {
        // Find alarm
        const alarm = state.alarms.find(a => a.id === alarmId);
        if (alarm) {
          triggerAlarm(alarm, true);
        }
        delete state.snoozedAlarms[alarmId];
      }
    });
  }

  // Trigger Active Ring overlay
  const overlayTrigger = document.getElementById('alarm-trigger-overlay');
  const ringingTitle = document.getElementById('ringing-title');
  const ringingLabel = document.getElementById('ringing-label');
  const ringingTimeDisplay = document.getElementById('ringing-time-display');
  const btnRingingSnooze = document.getElementById('btn-ringing-snooze');
  const btnRingingDismiss = document.getElementById('btn-ringing-dismiss');

  function triggerAlarm(alarm, isSnoozedAlert = false) {
    // Open ringing panel
    state.activeAlarm = alarm;
    ringingTitle.innerText = isSnoozedAlert ? "다시 울림 알람!" : "알람 울림!";
    ringingLabel.innerText = alarm.label;
    
    const fmtHour = String(alarm.rawHour).padStart(2, '0');
    const fmtMin = String(alarm.minute).padStart(2, '0');
    ringingTimeDisplay.innerText = `${fmtHour}:${fmtMin} ${alarm.period}`;

    // Show snooze button only if configured
    if (alarm.snooze > 0) {
      btnRingingSnooze.style.display = 'block';
      btnRingingSnooze.innerText = `다시 알림 (${alarm.snooze}분)`;
    } else {
      btnRingingSnooze.style.display = 'none';
    }

    overlayTrigger.classList.add('active');
    
    // Play synthetic synthesized sounds
    audioEngine.startAlarm(alarm.sound);

    // Send OS desktop notification
    triggerSystemNotification(
      isSnoozedAlert ? `[다시 알림] ${alarm.label}` : `[알람] ${alarm.label}`,
      `${fmtHour}:${fmtMin} ${alarm.period} 스케줄 시간입니다!`
    );

    // If it's a one-time alarm (no repeating days), disable it
    if (alarm.repeatDays.length === 0 && !isSnoozedAlert) {
      alarm.active = false;
      localStorage.setItem('aether_alarms', JSON.stringify(state.alarms));
      renderAlarms();
      updateActiveAlarmCount();
    }
  }

  // Dismiss Alarm
  btnRingingDismiss.addEventListener('click', () => {
    if (state.activeAlarm) {
      audioEngine.stop();
      overlayTrigger.classList.remove('active');
      state.activeAlarm = null;
    }
  });

  // Snooze Alarm
  btnRingingSnooze.addEventListener('click', () => {
    if (state.activeAlarm) {
      const alarm = state.activeAlarm;
      audioEngine.stop();
      overlayTrigger.classList.remove('active');
      
      // Calculate next expiration
      const nextAlertTime = Date.now() + alarm.snooze * 60 * 1000;
      state.snoozedAlarms[alarm.id] = nextAlertTime;
      
      // Notify user
      triggerSystemNotification(
        `다시 알림 설정됨`,
        `'${alarm.label}' 알람이 ${alarm.snooze}분 후에 다시 울립니다.`
      );

      state.activeAlarm = null;
    }
  });


  // --- ADD WORLD CLOCK LOGIC ---
  const modalAddWorld = document.getElementById('add-world-clock-modal');
  const btnAddWorldClock = document.getElementById('btn-add-world-clock');
  const btnCloseWorldModal = document.getElementById('btn-close-world-modal');
  const btnCancelWorldModal = document.getElementById('btn-cancel-world-modal');
  const btnSaveWorldClock = document.getElementById('btn-save-world-clock');

  btnAddWorldClock.addEventListener('click', () => {
    modalAddWorld.classList.add('active');
  });

  btnCloseWorldModal.addEventListener('click', () => modalAddWorld.classList.remove('active'));
  btnCancelWorldModal.addEventListener('click', () => modalAddWorld.classList.remove('active'));

  btnSaveWorldClock.addEventListener('click', () => {
    const rawVal = document.getElementById('world-city-select').value;
    const [zone, city] = rawVal.split('|');
    
    // Check if duplicate
    const exists = state.worldClocks.some(wc => wc.zone === zone);
    if (!exists) {
      state.worldClocks.push({
        id: 'wc_' + Date.now(),
        zone: zone,
        city: city
      });
      localStorage.setItem('aether_world_clocks', JSON.stringify(state.worldClocks));
      updateWorldClocks();
    }
    
    modalAddWorld.classList.remove('active');
  });

  // --- TAB 3: COUNTDOWN TIMER ENGINE ---
  const timerProgressRing = document.getElementById('timer-progress-ring');
  const timerCountdownText = document.getElementById('timer-countdown-text');
  const timerStatusLabel = document.getElementById('timer-status-label');
  const timerInputs = document.getElementById('timer-inputs');
  
  const elTimerHours = document.getElementById('timer-hours');
  const elTimerMinutes = document.getElementById('timer-minutes');
  const elTimerSeconds = document.getElementById('timer-seconds');
  
  const btnTimerStartPause = document.getElementById('btn-timer-start-pause');
  const btnTimerReset = document.getElementById('btn-timer-reset');
  const timerPlayIcon = document.getElementById('timer-play-icon');
  const timerBtnText = document.getElementById('timer-btn-text');
  
  const ringRadius = 88;
  const ringCircumference = 2 * Math.PI * ringRadius;
  
  // Set initial SVG progress styling
  timerProgressRing.style.strokeDasharray = ringCircumference;
  timerProgressRing.style.strokeDashoffset = ringCircumference;

  function updateTimerUI(secondsLeft) {
    const h = Math.floor(secondsLeft / 3600);
    const m = Math.floor((secondsLeft % 3600) / 60);
    const s = secondsLeft % 60;
    
    timerCountdownText.innerText = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
    
    // Progress Ring offset
    const progress = state.timer.totalSeconds > 0 ? (secondsLeft / state.timer.totalSeconds) : 0;
    const offset = ringCircumference - (progress * ringCircumference);
    timerProgressRing.style.strokeDashoffset = offset;
  }

  btnTimerStartPause.addEventListener('click', () => {
    if (state.timer.status === 'idle' || state.timer.status === 'paused') {
      // Start Countdown
      if (state.timer.status === 'idle') {
        const hrs = parseInt(elTimerHours.value) || 0;
        const mins = parseInt(elTimerMinutes.value) || 0;
        const secs = parseInt(elTimerSeconds.value) || 0;
        
        const total = (hrs * 3600) + (mins * 60) + secs;
        if (total <= 0) return; // Can't start a timer for 0 seconds
        
        state.timer.totalSeconds = total;
        state.timer.remainingSeconds = total;
      }
      
      // Visual switch to countdown display
      timerInputs.style.display = 'none';
      btnTimerReset.removeAttribute('disabled');
      
      // Update label and buttons
      state.timer.status = 'running';
      timerStatusLabel.innerText = '타이머 동작 중';
      timerPlayIcon.setAttribute('data-lucide', 'pause');
      timerBtnText.innerText = '일시 정지';
      btnTimerStartPause.classList.add('btn-timer-running');
      lucide.createIcons();
      
      updateTimerUI(state.timer.remainingSeconds);
      
      state.timer.intervalId = setInterval(() => {
        state.timer.remainingSeconds--;
        
        if (state.timer.remainingSeconds <= 0) {
          // Timer finished
          clearInterval(state.timer.intervalId);
          state.timer.status = 'idle';
          updateTimerUI(0);
          
          // Sound trigger & notification
          audioEngine.startAlarm('chime');
          triggerSystemNotification("타이머 완료!", "설정한 타이머 시간이 완료되었습니다!");
          
          // Alert message display
          alert("타이머 시간이 완료되었습니다!");
          audioEngine.stop(); // Turn off synthesized bell on alert dismiss
          
          resetTimerToIdle();
        } else {
          updateTimerUI(state.timer.remainingSeconds);
        }
      }, 1000);
      
    } else if (state.timer.status === 'running') {
      // Pause Countdown
      clearInterval(state.timer.intervalId);
      state.timer.status = 'paused';
      timerStatusLabel.innerText = '일시 정지됨';
      timerPlayIcon.setAttribute('data-lucide', 'play');
      timerBtnText.innerText = '다시 시작';
      btnTimerStartPause.classList.remove('btn-timer-running');
      lucide.createIcons();
    }
  });

  btnTimerReset.addEventListener('click', () => {
    resetTimerToIdle();
  });

  function resetTimerToIdle() {
    clearInterval(state.timer.intervalId);
    state.timer.intervalId = null;
    state.timer.status = 'idle';
    state.timer.totalSeconds = 0;
    state.timer.remainingSeconds = 0;
    
    // Restore elements
    timerInputs.style.display = 'block';
    timerStatusLabel.innerText = '타이머 대기 중';
    timerPlayIcon.setAttribute('data-lucide', 'play');
    timerBtnText.innerText = '시작';
    btnTimerReset.setAttribute('disabled', 'true');
    btnTimerStartPause.classList.remove('btn-timer-running');
    lucide.createIcons();
    
    timerCountdownText.innerText = '00:00:00';
    timerProgressRing.style.strokeDashoffset = ringCircumference;
  }

  // Presets listeners
  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const seconds = parseInt(btn.getAttribute('data-seconds'));
      
      resetTimerToIdle();
      
      const h = Math.floor(seconds / 3600);
      const m = Math.floor((seconds % 3600) / 60);
      const s = seconds % 60;
      
      elTimerHours.value = h;
      elTimerMinutes.value = m;
      elTimerSeconds.value = s;
      
      // Auto trigger start
      btnTimerStartPause.click();
    });
  });

  // --- TAB 4: HIGH-PRECISION STOPWATCH ENGINE ---
  const swMainTime = document.getElementById('stopwatch-main-time');
  const swMs = document.getElementById('stopwatch-ms');
  const btnSwStartPause = document.getElementById('btn-stopwatch-start-pause');
  const btnSwLap = document.getElementById('btn-stopwatch-lap');
  const btnSwReset = document.getElementById('btn-stopwatch-reset');
  const swPlayIcon = document.getElementById('stopwatch-play-icon');
  const swBtnText = document.getElementById('stopwatch-btn-text');
  const lapListBody = document.getElementById('lap-list-body');
  const lapCountEl = document.getElementById('lap-count');

  function updateStopwatchDisplay() {
    const elapsed = Date.now() - state.stopwatch.startTime + state.stopwatch.elapsedTime;
    
    const minutes = Math.floor(elapsed / 60000);
    const seconds = Math.floor((elapsed % 60000) / 1000);
    const milliseconds = Math.floor((elapsed % 1000) / 10);
    
    const minStr = String(minutes).padStart(2, '0');
    const secStr = String(seconds).padStart(2, '0');
    const msStr = String(milliseconds).padStart(2, '0');
    
    swMainTime.innerText = `${minStr}:${secStr}`;
    swMs.innerText = `.${msStr}`;
    
    state.stopwatch.animationFrameId = requestAnimationFrame(updateStopwatchDisplay);
  }

  btnSwStartPause.addEventListener('click', () => {
    if (state.stopwatch.status === 'idle' || state.stopwatch.status === 'paused') {
      // Start Stopwatch
      state.stopwatch.status = 'running';
      state.stopwatch.startTime = Date.now();
      
      // Update Buttons UI
      swPlayIcon.setAttribute('data-lucide', 'pause');
      swBtnText.innerText = '일시 정지';
      btnSwStartPause.classList.add('btn-timer-running');
      btnSwLap.removeAttribute('disabled');
      btnSwReset.removeAttribute('disabled');
      lucide.createIcons();
      
      updateStopwatchDisplay();
      
    } else if (state.stopwatch.status === 'running') {
      // Pause Stopwatch
      cancelAnimationFrame(state.stopwatch.animationFrameId);
      state.stopwatch.elapsedTime += Date.now() - state.stopwatch.startTime;
      state.stopwatch.status = 'paused';
      
      // Update Buttons UI
      swPlayIcon.setAttribute('data-lucide', 'play');
      swBtnText.innerText = '다시 시작';
      btnSwStartPause.classList.remove('btn-timer-running');
      btnSwLap.setAttribute('disabled', 'true');
      lucide.createIcons();
    }
  });

  btnSwLap.addEventListener('click', () => {
    if (state.stopwatch.status !== 'running') return;
    
    const currentTotal = Date.now() - state.stopwatch.startTime + state.stopwatch.elapsedTime;
    
    // Calculate relative lap duration
    const previousCumulative = state.stopwatch.laps.length > 0 
      ? state.stopwatch.laps[0].cumulative 
      : 0;
    const lapDuration = currentTotal - previousCumulative;
    
    const newLap = {
      number: state.stopwatch.laps.length + 1,
      duration: lapDuration,
      cumulative: currentTotal
    };
    
    // Add to state at the front of the list (newest lap displays first)
    state.stopwatch.laps.unshift(newLap);
    renderLaps();
  });

  btnSwReset.addEventListener('click', () => {
    cancelAnimationFrame(state.stopwatch.animationFrameId);
    state.stopwatch.status = 'idle';
    state.stopwatch.startTime = 0;
    state.stopwatch.elapsedTime = 0;
    state.stopwatch.laps = [];
    
    // UI Reset
    swMainTime.innerText = '00:00';
    swMs.innerText = '.00';
    
    swPlayIcon.setAttribute('data-lucide', 'play');
    swBtnText.innerText = '시작';
    btnSwStartPause.classList.remove('btn-timer-running');
    btnSwLap.setAttribute('disabled', 'true');
    btnSwReset.setAttribute('disabled', 'true');
    lucide.createIcons();
    
    renderLaps();
  });

  function formatTimeMs(totalMs) {
    const min = Math.floor(totalMs / 60000);
    const sec = Math.floor((totalMs % 60000) / 1000);
    const ms = Math.floor((totalMs % 1000) / 10);
    return `${String(min).padStart(2,'0')}:${String(sec).padStart(2,'0')}.${String(ms).padStart(2,'0')}`;
  }

  function renderLaps() {
    lapListBody.innerHTML = '';
    
    if (state.stopwatch.laps.length === 0) {
      lapCountEl.innerText = '0 랩';
      lapListBody.innerHTML = `
        <tr class="empty-row">
          <td colspan="3">기록된 랩 타임이 없습니다.</td>
        </tr>
      `;
      return;
    }
    
    lapCountEl.innerText = `${state.stopwatch.laps.length} 랩`;
    
    // Determine fastest and slowest laps (requires at least 2 laps to compare logically)
    let fastestId = -1;
    let slowestId = -1;
    
    if (state.stopwatch.laps.length >= 2) {
      let minDuration = Infinity;
      let maxDuration = -Infinity;
      
      state.stopwatch.laps.forEach(l => {
        if (l.duration < minDuration) {
          minDuration = l.duration;
          fastestId = l.number;
        }
        if (l.duration > maxDuration) {
          maxDuration = l.duration;
          slowestId = l.number;
        }
      });
    }
    
    state.stopwatch.laps.forEach(lap => {
      const row = document.createElement('tr');
      
      let highlightClass = '';
      if (lap.number === fastestId) highlightClass = 'fastest-lap';
      else if (lap.number === slowestId) highlightClass = 'slowest-lap';
      
      if (highlightClass) row.className = highlightClass;
      
      row.innerHTML = `
        <td class="lap-number">랩 ${lap.number}</td>
        <td class="lap-time-delta">${formatTimeMs(lap.duration)}</td>
        <td class="lap-time-cumulative">${formatTimeMs(lap.cumulative)}</td>
      `;
      
      lapListBody.appendChild(row);
    });
  }


  // --- INIT BOOTSTRAP ---
  renderAlarms();
  updateActiveAlarmCount();
  
  // Run Clock ticks
  updateClock();
  setInterval(updateClock, 1000);
});
