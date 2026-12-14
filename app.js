const $ = id => document.getElementById(id)
const tabs = [...document.querySelectorAll("nav button")]
const pages = [...document.querySelectorAll("main section")]
const key = "eye.notebook.v1"
let book = JSON.parse(localStorage.getItem(key) || "[]")
let editing = -1
let articles = []
let map, markers
function switchTab(i) {
  tabs.forEach((tab,j) => tab.classList.toggle("active", i === j))
  pages.forEach((page,j) => page.hidden = i !== j)
  if (!i) map?.invalidateSize()
  if (i === 2) analytics()
  if (i === 4 && performance.memory) {
    const mb = performance.memory.usedJSHeapSize / 1048576
    $("heap").textContent = "Estimated JavaScript heap when opened: " + mb.toFixed(1) +
      " MiB. This excludes other browser memory. In Chrome press Shift + Esc for the tab’s memory footprint."
  }
}
tabs.forEach((tab,i) => tab.onclick = () => switchTab(i))
switchTab(0)
function clock() {
  $("clock").textContent = new Date().toISOString().slice(11,19) + " UTC"
}
clock()
setInterval(clock,1000)
function element(tag,text) {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}
function button(label,action) {
  const node = element("button",label)
  node.onclick = action
  return node
}
function link(item) {
  const anchor = element("a",item.title)
  anchor.href = item.url
  anchor.target = "_blank"
  anchor.rel = "noopener noreferrer"
  return anchor
}
document.querySelectorAll(".channels a").forEach(a => {
  a.target = "_blank"
  a.rel = "noopener noreferrer"
})
function edit(i, draft = {}) {
  editing = i
  const item = book[i] || draft
  for (const field of ["title","ticker","notes","state"]) {
    $(field).value = item[field] || (field === "state" ? "Note" : "")
  }
  $("saved").textContent = ""
  switchTab(1)
  $("notes").focus()
}
function listEntries() {
  $("entries").replaceChildren()
  book.forEach((item,i) => $("entries").prepend(button(
    [item.ticker,item.title].filter(Boolean).join(" · "), () => edit(i))))
  $("download").disabled = !book.length
}
function persist(next) {
  try {
    localStorage.setItem(key, JSON.stringify(next))
  } catch {
    alert("Browser storage is full or disabled. Export your notebook before continuing.")
    return false
  }
  book = next
  listEntries()
  return true
}
$("fresh").onclick = () => edit(-1)
$("editor").onsubmit = event => {
  event.preventDefault()
  const next = book.slice()
  const i = editing < 0 ? next.length : editing
  next[i] = {title:$("title").value.trim(), ticker:$("ticker").value.trim().toUpperCase(),
    notes:$("notes").value, state:$("state").value}
  if (!next[i].title || !next[i].notes.trim()) return
  if (persist(next)) {
    editing = i
    $("saved").textContent = "Saved locally"
  }
}
listEntries()
const prefix = "# Eye.Cee.Us notebook\n\n"
function encodeBook(entries) {
  return prefix + entries.map(({title,ticker,state,notes}) =>
    "## " + title + "\nTicker: " + ticker + "\nStatus: " + state + "\n\n" +
    notes.replace(/^([\\]*## )/gm,"\\$1")).join("\n\n")
}
function decodeBook(text,name) {
  text = text.replace(/\r\n?/g,"\n")
  if (!text.startsWith(prefix)) return [{title:name.replace(/\.md$|\.markdown$/i,""),ticker:"",state:"Note",notes:text}]
  return text.slice(prefix.length).split(/\n\n(?=## )/).map(block => {
    const match = /^## (.+)\nTicker: (.*)\nStatus: (.+)\n\n([\s\S]*)$/.exec(block)
    if (!match || !["Note","Open thesis","Supported","Challenged","Closed"].includes(match[3]))
      throw Error("Check the notebook headings and statuses.")
    return {title:match[1],ticker:match[2],state:match[3],notes:match[4].replace(/^\\(?=\\*## )/gm,"")}
  })
}
$("download").onclick = () => {
  const file = new Blob([encodeBook(book)],{type:"text/markdown"})
  const a = document.createElement("a")
  a.href = URL.createObjectURL(file)
  a.download = "Eye-of-Sov-"+new Date().toISOString().slice(0,10)+".md"
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
$("upload").onchange = async event => {
  try {
    const incoming = []
    for (const file of event.target.files) {
      if (file.size > 2000000) throw Error("Choose Markdown files under 2 MB.")
      incoming.push(...decodeBook(await file.text(),file.name))
    }
    const unique = new Map([...book,...incoming].map(item=>[JSON.stringify(item),item]))
    const count = unique.size-book.length
    if (persist([...unique.values()])) $("report").textContent = count+" added · "+(incoming.length-count)+" duplicates skipped"
  } catch(error) {
    $("report").textContent = error.message
  }
  event.target.value = ""
}

const themes = [
  ["RTX / LMT","defen[cs]e|aerospace|airlines?|boeing|airbus|pentagon|nato","Check funded orders, delivery schedules and segment margins."],
  ["NVDA / MSFT","chips?|semiconductor|AI|data cent(?:er|re)s?|taiwan","Check export restrictions and customer capital spending."],
  ["DUK","power grid|electricity|utilities|nuclear|natural gas|energy","Check fuel recovery, rate approvals and financing needs."],
  ["PLTR","palantir|government contracts?|procurement","Check award timing and funded contract value."],
  ["VOO / QQQ","inflation|interest rates?|federal reserve|tariffs?","Check discount rates and earnings assumptions."]
].map(([tickers,pattern,question])=>({tickers,match:new RegExp("\\b("+pattern+")\\b","i"),question}))
function card(item,theme) {
  const row = element("div","")
  row.className = "row"
  row.append(element("small",item.source+" · "+new Date(item.date).toLocaleString()),link(item))
  if (theme) row.append(element("p",theme.tickers+" — "+theme.question))
  const body = item.title+"\n"+item.source+" · "+new Date(item.date).toISOString()+"\n"+item.url
  row.append(element("br",""),button("+ Notebook",()=>edit(-1,{
    title:item.title,ticker:theme?.tickers || "",notes:body+"\n\n"+(theme?.question || "")})))
  return row
}
function analytics() {
  const tracker = $("tracker")
  tracker.replaceChildren()
  book.forEach((note,i)=>{
    if (note.state !== "Note") tracker.append(button([note.state,note.ticker,note.title].join(" · "),()=>edit(i)))
  })
  if (!tracker.children.length) tracker.textContent = "Save an Open thesis in Research Notebook to begin."
  $("signals").replaceChildren()
  for (const item of articles) {
    const theme = themes.find(t=>t.match.test(item.title))
    if (theme) $("signals").append(card(item,theme))
  }
  if (!$("signals").children.length) $("signals").textContent = "No matching headlines in this feed."
}
function briefing() {
  const q = $("query").value.trim().toLowerCase()
  const theme = themes.find(t=>t.tickers.toLowerCase().split(" / ").includes(q))
  const hits = articles.filter(a => a.title.toLowerCase().includes(q) || theme?.match.test(a.title))
  $("brief").replaceChildren(element("small",theme ? theme.tickers+" · sector matches" : hits.length+" headlines"))
  for (const item of hits.slice(0,q ? 10 : 4)) $("brief").append(link(item))
}
$("query").oninput = briefing
const countries = [
  ["USA|US|United States|Washington|Trump|American",39,-98],["Canada",55,-106],["Mexico",23,-102],
  ["Brazil", -11,-53],["Venezuela",7,-66],["Argentina",-35,-65],["Colombia",4,-73],
  ["UK|Britain|British|England|London",54,-3],["France|French|Paris",46,2],["Germany|German",51,10],
  ["Italy",42,12],["Spain",40,-4],["Poland",52,19],["Ukraine|Kyiv|Ukrainian",49,32],
  ["Russia|Moscow|Russian|Putin",60,90],["Turkey|Türkiye",39,35],["Iran|Tehran|Iranian",32,54],
  ["Israel|Israeli",31,35],["Gaza|Palestinian",31.4,34.4],["Lebanon|Beirut",34,36],
  ["Syria",35,38],["Saudi Arabia",24,45],["Iraq",33,44],["Yemen",15,48],["Egypt",27,30],
  ["Sudan",15,30],["Nigeria",9,8],["Kenya",0,38],["South Africa",-30,25],["Congo",-3,23],
  ["India|Indian",22,79],["Pakistan",30,69],["Afghanistan",34,66],["China|Beijing|Chinese",35,104],
  ["Japan|Tokyo",36,138],["Taiwan",24,121],["South Korea",36,128],["North Korea",40,127],
  ["Australia",-25,134],["Indonesia",-4,116],["Philippines",13,122],["Thailand",15,101]
]
function drawMap() {
  if (!window.L) {
    $("map").textContent = "Map library unavailable. Reload to reconnect."
    return
  }
  if (!map) {
    map = L.map("map",{minZoom:1,maxZoom:9,zoomSnap:0.25,maxBounds:[[-85,-190],[85,190]]})
    map.attributionControl.addAttribution("Natural Earth")
    fetch("https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@v5.1.2/geojson/ne_110m_admin_0_countries.geojson")
      .then(response=>response.json())
      .then(data=>{
        const land = L.geoJSON(data,{
          style:{color:"#536977",weight:0.75,fillColor:"#223642",fillOpacity:1},
          onEachFeature:(feature,layer)=>layer.bindTooltip(feature.properties.NAME)
        }).addTo(map)
        land.bringToBack()
      }).catch(()=> $("legend").textContent="Map outlines unavailable · Reload to retry")
    markers = L.layerGroup().addTo(map)
  }
  markers.clearLayers()
  const show = subset => {
    $("stories").replaceChildren(...subset.map(item=>card(item)))
    $("wire").scrollTop = 0
  }
  $("reset").onclick = ()=>{
    map.fitBounds([[-53,-166],[73,175]])
    show(articles)
    $("legend").textContent = "Country mentions · Select a dot to filter World News"
  }
  for (const [aliases,lat,lon] of countries) {
    const pattern = new RegExp("\\b("+aliases+")\\b","g")
    const hits = articles.filter(item=>item.title.match(pattern))
    if (!hits.length) continue
    const label = aliases.split("|")[0]+" · "+hits.length+" headlines"
    L.circleMarker([lat,lon],{radius:4+Math.sqrt(hits.length)*2,color:"#ffbc58",weight:1.5,fillOpacity:.55})
      .bindTooltip(label).on("click",()=>{show(hits); $("legend").textContent = label+" · Country mentions only"}).addTo(markers)
  }
  $("reset").onclick()
}
let lastCheck = 0
async function refresh() {
  if ($("refresh").disabled) return
  $("refresh").disabled = true
  try {
    const data = await (await fetch("/news")).json()
    if (!data.items?.length) throw Error("Feeds unavailable")
    lastCheck = Date.now()
    articles = data.items
    $("health").textContent = "Fetched "+new Date(data.updated).toLocaleString()+
      (data.offline.length ? " · Offline: "+data.offline.join(", ") : " · 4 feeds")
    if (!window.L) $("stories").replaceChildren(...articles.map(item=>card(item)))
    briefing()
    analytics()
    drawMap()
  } catch(error) {
    $("health").textContent = error.message+" · Refresh to retry. Previous headlines may be stale."
  } finally {
    $("refresh").disabled = false
  }
}
$("refresh").onclick = refresh
refresh()
setInterval(()=>{if (!document.hidden) refresh()},600000)

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && Date.now() - lastCheck >= 600000) refresh()
})
