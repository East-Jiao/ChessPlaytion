import { reactive } from 'vue'
import { packs, puzzleKeys } from '../puzzles/index.js'

const storageKey='qige.trials.v1'
export const cleared=reactive(Object.fromEntries(puzzleKeys.map(key=>[key,[]])))
export const progress=reactive({persistent:true})

function readSaved(){
  try {
    const saved=JSON.parse(localStorage.getItem(storageKey)||'{}')
    for (const key of puzzleKeys) {
      if(!Array.isArray(saved?.[key])) continue
      for(const index of saved[key]) {
        if(Number.isInteger(index) && packs[key][index] && !cleared[key].includes(index))
          cleared[key].push(index)
      }
    }
  } catch { progress.persistent=false }
}

readSaved()
export function markCleared(key,index){
  readSaved()
  if(!cleared[key].includes(index)) cleared[key].push(index)
  try {
    localStorage.setItem(storageKey,JSON.stringify(cleared))
    progress.persistent=true
  } catch { progress.persistent=false }
}
export function firstUnsolved(key) {
  return packs[key].findIndex((_,i)=>!cleared[key].includes(i))
}
