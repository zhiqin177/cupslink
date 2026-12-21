// The relay only receives the relationship envelope. No vault, SQL or key access.
export const hour = 3600000
export const lifetime = 48 * hour
export const topics = ['日常','工作','想念','心情','计划']
export const scopes = [...topics,'原文']
export const anytime = () => ({zone:'Asia/Shanghai',start:'00:00',end:'00:00',quiet:false,from:'22:00',to:'08:00'})
const zones = new Map()
export function clock(zone) {
  if (!zones.has(zone)) {
    if (zones.size > 500) zones.clear()
    zones.set(zone,new Intl.DateTimeFormat('en-GB',{hourCycle:'h23',hour:'2-digit',minute:'2-digit',timeZone:zone}))
  }
  return zones.get(zone)
}
export function inside(t,start,end) {
  return start === end || (start < end ? start <= t && t < end : start <= t || t < end)
}
export function accepts(s,now) {
  const t = clock(s.zone).format(now)
  return inside(t,s.start,s.end) && !(s.quiet && inside(t,s.from,s.to))
}
export function allowed(pair) {
  return scopes.filter(s=>pair.people.every(u=>pair.permissions[u]?.includes(s)))
}
export function active(pair) {
  return Boolean(pair && !pair.paused && pair.people.every(u=>pair.permissions[u]))
}
export function permitted(pair,card) {
  const rights = allowed(pair)
  return active(pair) && pair.people.includes(card.from) && pair.people.includes(card.to)
    && card.to !== card.from && card.bond===pair.id && rights.includes(card.topic)
    && (!card.quotes.length || rights.includes('原文'))
    && (!card.parent || pair.mail.some(x=>x.id===card.parent && x.status==='sent' && x.to===card.from && x.from===card.to))
}
export function settle(pair,now) {
  let wake=null
  for (const m of pair.mail) {
    if (m.status!=='queued') continue
    if (!m.approval || !permitted(pair,m)) m.status='void'
    else if (now>=m.expires) m.status='expired'
    else if (now>=m.after && accepts(pair.windows[m.to],now)) {
      m.status='sent'
      m.delivered=now
    } else {
      // Re-evaluate on the next local minute boundary (DST-safe), delay or expiry.
      const next=Math.min(m.expires,m.after>now?m.after:(Math.floor(now/60000)+1)*60000)
      wake=Math.min(wake??Infinity,next)
    }
  }
  return wake
}
