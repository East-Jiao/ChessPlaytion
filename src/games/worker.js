import { AI } from './ai.js'

self.onmessage = ({data: {key, state, level}}) => {
  self.postMessage(AI[key].pickMove(state, level))
}
