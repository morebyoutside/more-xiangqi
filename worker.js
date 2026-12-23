import { search } from './ai.js'
self.onmessage = ({ data: { b, s, level, options } }) => self.postMessage(search(b, s, level, options))
