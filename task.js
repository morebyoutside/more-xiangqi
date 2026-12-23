import { moves, legal } from './rules.js'
import { budgets } from './ai.js'
export class Engine {
  cancel() {
    this.job?.stop()
    this.job = null
  }
  run(b, s, level, options, done) {
    this.cancel()
    let w, timer
    const job = {
      stop: () => {
        clearTimeout(timer)
        w?.terminate()
      },
    }
    this.job = job
    const finish = (data) => {
      if (job !== this.job) return
      this.cancel()
      let fallback = !legal(b, s, data?.move)
      let list = fallback ? moves(b, s) : []
      done(fallback ? (list.find((m) => !options.avoid?.includes(m)) ?? list[0]) : data.move, fallback)
    }
    timer = setTimeout(() => finish(), (options.ms ?? budgets[level]) + 1600)
    try {
      w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
      w.onmessage = (e) => finish(e.data)
      w.onerror = () => finish()
      w.postMessage({ b, s, level, options })
    } catch {
      finish()
    }
  }
}
