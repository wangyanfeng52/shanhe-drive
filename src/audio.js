// Offline motor and roadside sounds. No device is opened until the user opts in.
const clamp = (n, max = 1) => Math.min(max, Math.max(0, Number.isFinite(n) ? n : 0))
const ratios = [15.5, 26, 39, 53, 64, 77] // m/s at the upshift point
const target = (param, value, at, tau = .045) => param.setTargetAtTime(value, at, tau)

export function makeMotor(ctx, master) {
  const vol = (level = 0, dest = master) => {
    const g = ctx.createGain()
    g.gain.value = level
    g.connect(dest)
    return g
  }
  const band = (type, hz, q, dest) => {
    const filter = ctx.createBiquadFilter()
    filter.type = type
    filter.frequency.value = hz
    filter.Q.value = q
    filter.connect(dest)
    return filter
  }
  // Each cycle covers two crank revolutions. Deliberately uneven low firing
  // orders give the exhaust a deeper sound than a single pitch-shifted sine.
  function bank(harmonics, dest) {
    const osc = ctx.createOscillator()
    const real = new Float32Array(65), imag = new Float32Array(65)
    for (const [i, strength] of harmonics) {
      real[i] = strength * Math.cos(i * i * .183)
      imag[i] = strength * Math.sin(i * i * .183)
    }
    osc.setPeriodicWave(ctx.createPeriodicWave(real, imag))
    osc.frequency.value = 8
    osc.connect(dest)
    osc.start()
    return osc
  }
  const body = vol(), intake = vol()
  const low = band('lowpass', 550, 0, body), high = band('lowpass', 1200, 1, intake)
  const crank = bank([[2,.46],[3,.22],[4,.77],[5,.16],[6,.21],[8,1],[10,.12],[12,.29],[16,.36],[20,.12],[24,.21],[32,.14],[40,.12]], low)
  const air = bank([[4,.13],[6,.13],[8,.34],[12,.25],[16,.56],[18,.15],[24,.44],[28,.09],[32,.33],[40,.21],[48,.17],[56,.12],[64,.05]], high)
  // The same seeded two-second buffer feeds independent rolling, wind,
  // intake and impact filters. Loop points fall inside stationary noise.
  const noise = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 2.31), ctx.sampleRate)
  let seed = 43979
  for (let ch = 0; ch < 2; ++ch) {
    const samples = noise.getChannelData(ch)
    for (let i = 0; i < samples.length; ++i) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      samples[i] = seed / 2147483648 - 1
    }
  }
  function loop(type, center, q, offset) {
    const out = vol()
    const filter = band(type, center, q, out)
    const src = ctx.createBufferSource()
    src.buffer = noise
    src.loop = true
    src.connect(filter)
    src.start(0, offset)
    return {out, gain:out.gain, rate:src.playbackRate, hz:filter.frequency}
  }
  const wind = loop('lowpass', 680, -3, .18)
  const road = loop('bandpass', 320, .7, .58)
  const rasp = loop('bandpass', 500, .84, .97)
  const skid = loop('bandpass', 1030, 8, 1.46)
  const flutter = loop('lowpass', 17, 0, 1.95)
  flutter.gain.value = 580
  flutter.out.disconnect()
  flutter.out.connect(crank.detune)
  flutter.out.connect(air.detune)

  // A short filtered pair of reflections follows the car inside underpasses.
  const reflection=vol(),taps=[ctx.createDelay(.25),ctx.createDelay(.25)]
  const returning=band('lowpass',1870,-1.7,reflection)
  taps[0].delayTime.value=.058;taps[1].delayTime.value=.122
  for(const tap of taps){body.connect(tap);intake.connect(tap);tap.connect(returning)}
  const passing=loop('bandpass',532,1.2,1.71)
  const tune={gt:[278,1,.91,1,.84],apex:[338,1.14,1.44,1.03,1.29],torino:[313,.93,1.06,1.06,.96],atlas:[258,.82,.91,1.06,.84],regent:[265,.91,.73,.72,.58]}
  let gear = 0, cut = 0, rpm = 900
  function update(dt, speed, throttle, slip, dirt, id='gt', surface='asphalt', pass=0, at=ctx.currentTime) {
    const t = at
    const [top,pitch,undertone,weight,treble]=tune[id]||tune.gt
    const v = clamp(Math.abs(speed), 99), u = clamp(v*3.6/top), shift=v*77*3.6/top
    target(reflection.gain,surface==='tunnel'?.19:0,t,.089)
    target(passing.gain,.23*clamp(pass),t,.041)
    target(passing.hz,345+621*clamp(pass)+224*u,t,.066)
    const load = clamp(throttle), roll = clamp(v/7)
    const last = gear
    while (gear < ratios.length - 1 && shift > ratios[gear]) gear++
    while (gear > 0 && shift < ratios[gear - 1]*.84) gear--
    cut = gear > last ? .125 : Math.max(0, cut - dt)
    const drive = load * (1 - .9 * clamp(cut * 13))
    const revs = 885 + 5600 * shift/ratios[gear] + drive*(135 + 550*(1-roll)) + clamp(slip)*400
    rpm += (Math.min(7300, revs) - rpm) * (1 - Math.exp(-dt * (last !== gear ? 16 : 10)))
    const hz = pitch * rpm/120
    target(crank.frequency, hz, t, .023)
    target(air.frequency, hz*1.002*undertone, t, .025)
    target(low.frequency, 260 + hz*10 + drive*360, t)
    target(high.frequency, 700 + hz*18 + drive*1200, t)
    target(body.gain, weight*(.127 + .051*roll + .109*drive), t)
    target(intake.gain, treble*(.012 + .055*drive + .019*u), t)
    target(rasp.hz, 210 + hz*13, t)
    target(rasp.gain, .037 + .145*drive + .038*roll, t)
    target(wind.hz, 390 + 1170*u, t, .19)
    target(wind.gain, .21*u*u, t, .16)
    target(road.rate, .7 + .42*u, t)
    target(road.hz, (dirt ? 515 : surface==='wet'?1040:210) + 210*u, t)
    target(road.gain, roll*((dirt ? .31 : surface==='wet'?.22:.064) + .083*u), t)
    target(skid.hz, 900 + 360*clamp(slip) + 91*Math.sin(29*t), t, .019)
    target(skid.gain, roll * clamp(slip) * (dirt ? .13 : .44), t, .03)
  }

  const playing = new Set()
  function voice(source, amp, start, duration, filter) {
    const gain = vol()
    source.connect(filter ? filter(gain) : gain)
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(amp, start + .008)
    gain.gain.exponentialRampToValueAtTime(.0001, start + duration)
    playing.add(source)
    source.onended = () => { playing.delete(source); source.disconnect(); gain.disconnect() }
    source.start(start)
    source.stop(start + duration + .01)
  }
  function tone(hz, amp, start, duration, endHz = hz) {
    const o = ctx.createOscillator()
    o.type = 'sine'
    o.frequency.setValueAtTime(hz, start)
    if (endHz !== hz) o.frequency.exponentialRampToValueAtTime(endHz, start + duration*.64)
    voice(o, amp, start, duration)
  }
  let lastHit = -10
  function cue(name) {
    const now = ctx.currentTime
    if (name === 'hit') {
      if (now-lastHit < .24) return
      lastHit = now
      const thump = ctx.createBufferSource()
      thump.buffer = noise
      voice(thump, .61, now, .25, out => band('lowpass', 1300, -1, out))
      tone(123, .23, now, .24, 38)
      return
    }
    const notes = {
      select: [784], tick: [587], go: [1175], checkpoint: [880,1319], finish: [587,740,880,1175,1480]
    }[name]
    if (!Array.isArray(notes)) return
    notes.forEach((hz, i) => {
      const start = now + i*(name === 'finish' ? .117 : .074)
      const d = name === 'select' ? .093 : name === 'tick' ? .17 : name === 'checkpoint' ? .32 : .65
      const amp = name === 'select' ? .081 : name === 'checkpoint' ? .11 : .15
      tone(hz, amp, start, d)
      tone(hz*2, amp*.19, start, d*.52)
    })
  }
  function hush() {
    for (const source of playing) source.stop(ctx.currentTime+.045)
    for (const gain of [body.gain,intake.gain,rasp.gain,wind.gain,road.gain,skid.gain,passing.gain,reflection.gain]) {
      target(gain, 0, ctx.currentTime, .009)
    }
  }
  return { update, cue, hush }
}

export function createAudio() {
  let ctx, master, motor, sleep
  let enabled = false, paused = false, active = false, disposed = false
  const page = globalThis.document
  const close = () => {
    try { ctx?.close()?.catch(() => {}) } catch {}
    ctx = master = motor = null
  }
  function sync(force = false) {
    if (!ctx) return
    const audible = enabled && !paused && !page?.hidden
    if (!force && audible === active && (!audible || ctx.state === 'running')) return
    clearTimeout(sleep)
    active = audible
    if (audible) {
      try { ctx.resume()?.catch(() => {}) } catch {}
      target(master.gain, .69, ctx.currentTime, .016)
    } else {
      target(master.gain, 0, ctx.currentTime, .008)
      motor.hush()
      sleep = setTimeout(() => {
        if (!ctx || active) return
        try { ctx.suspend()?.catch(() => {}) } catch {}
      }, 80)
    }
  }
  function enable(on) {
    if (disposed) return false
    const fresh = on && !ctx
    if (fresh) {
      try {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext
        if (!AC) return false
        ctx = new AC({latencyHint:'interactive'})
        master = ctx.createGain()
        master.gain.value = 0
        master.connect(ctx.destination)
        motor = makeMotor(ctx, master)
        page?.addEventListener('visibilitychange', sync)
      } catch {
        close()
        return false
      }
    }
    enabled = Boolean(on)
    sync(fresh)
    return enabled
  }
  return {
    enable,
    update(dt, speed, gas, slip, dirt, id, surface, pass) {
      if (active && ctx.state === 'running') motor.update(clamp(dt, .2), speed, gas, slip, dirt, id, surface, pass)
    },
    pause(yes) { paused = Boolean(yes); sync() },
    cue(name) { if (active) motor.cue(name) },
    destroy() {
      clearTimeout(sleep)
      page?.removeEventListener('visibilitychange', sync)
      active = enabled = false
      disposed = true
      close()
    }
  }
}


