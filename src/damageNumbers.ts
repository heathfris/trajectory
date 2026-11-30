import { VISUAL_CONFIG as V } from './config/visuals'

export type DamageSource = 'lightning' | 'fire' | 'ice' | 'poison' | 'trail' | 'other'
export function damageColor(source: DamageSource) {
  return source === 'lightning' ? V.numbers.lightning : source === 'fire' ? V.numbers.fire : source === 'ice' ? V.numbers.ice : source === 'poison' ? V.numbers.poison : 0xffffff
}
