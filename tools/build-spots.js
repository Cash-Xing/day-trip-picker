// 把觀光署的 AttractionList.json 整理成網站用的 data/spots.json
// 用法（需要 Node.js，網站本身不會用到這支程式）：
//   node tools/build-spots.js <AttractionList.json 的路徑>
// 原始檔下載：https://data.gov.tw/dataset/7777
const fs = require('fs')
const path = require('path')

const REGIONS = {
	north: ['臺北市', '新北市', '基隆市', '宜蘭縣'],
	taoyuan: ['桃園市', '新竹市', '新竹縣', '苗栗縣'],
	central: ['臺中市', '彰化縣', '南投縣'],
}

// 精選景點：列表排在最前面（名稱需和官方資料相同）
const FEATURED = `和平島地質公園,南港山系_象山親山步道,野柳地質公園,十分瀑布公園,九份老街,淡水老街,三峽老街,深坑老街,國立故宮博物院,國立海洋科技博物館,蘭陽博物館,新北市立鶯歌陶瓷博物館,國立傳統藝術中心宜蘭傳藝園區,國立臺灣科學教育館,臺北市立兒童新樂園,永安漁港,石門水庫,獅頭山,新竹漁港,大溪老街,內灣老街,北埔老街,勝興車站,臺灣客家文化館,三義木雕博物館,玻璃工藝博物館,新竹市立動物園,飛牛牧場,小人國,六福村主題遊樂園,高美濕地_高美野生動物保護區,水社碼頭,溪頭自然教育園區,大坑9號及9-1號登山步道,鹿港老街,審計新村,集集火車站,第二市場,國立自然科學博物館,國立台灣美術館,臺中國家歌劇院,臺中綠美圖(臺中市立美術館與臺中市立圖書館),九族文化村,清境農場,麗寶樂園渡假區,台明將台灣玻璃館`.split(',')

// 由上往下比對，先符合的先採用。has(...) 檢查官方的分類代碼
const TYPE_RULES = [
	['family', (n, has) => /樂園|遊樂園|動物園|農場|牧場|農園|果園|莊園|休閒農業|觀光工廠|小人國|文化村|科學教育館/.test(n) || has(20)],
	['food', (n) => /老街|商圈|夜市|市場|商店街|地下街|美食|漁港/.test(n)],
	['nature', (n) => /步道|古道|瀑布|濕地|森林|水庫|自行車道|單車道|鐵馬道|海灘|沙灘|海岸|海水浴場|溫泉|冷泉|地質|生態公園|[山湖潭溪岬泉]$/.test(n)],
	['family', (n, has) => has(9, 14)],
	['museum', (n) => !/遊客中心|旅遊中心|旅服中心|服務中心|活動中心/.test(n) && /館|藝術中心|文化中心|藝文中心|劇場|劇院|戲院|戲苑|藝廊|畫廊|美術|文創|工坊|工作室|歌劇院|綠美圖/.test(n)],
	['culture', (n, has) => /[宮廟寺祠堂]$|教堂|孔廟|古厝|故居|古蹟|城門|車站|老宅|燈塔/.test(n) || has(3, 4, 22)],
	['nature', (n, has) => has(2, 7, 8, 10, 11, 16, 17, 19, 24)],
	['food', (n, has) => has(6)],
	['museum', (n, has) => has(5, 25, 26)],
	['leisure', () => true],
]

// 規則判斷不準的景點，直接指定類型
const TYPE_FIX = { 審計新村: 'food', 國立故宮博物院: 'museum' }

const INDOOR = /博物館|美術館|文化館|文物館|展示館|陳列館|故事館|紀念館|藝術館|科學教育館|圖書館|生活館|體驗館|玻璃館|探索館|歌劇院|劇場|劇院|戲院|戲苑|藝廊|畫廊|地下街|觀光工廠|綠美圖|故宮/
const CLOSED = /封閉|關閉|暫停開放|歇業/

const normalize = (s) => s.replace(/台/g, '臺').replace(/\s/g, '')
const near = (a, b) => Math.hypot(a.lat - b.lat, a.lon - b.lon) < 0.015

// 官方常把公告寫在介紹最前面，例如「■即日起暫停開放」
const NOTICE = /暫停(開放|營業|參觀)|暫時(休園|封閉|關閉)|暫不開放|(?<!並)未開放|休園整理|閉館進行|封閉(施工|公告|部分)|分期開放|暫緩前往|施工期程|最新資訊以|^公告：/
const NOTICE_MARKED = /^[■※].*(即日起|公告|暫停|封閉|施工|開工|預約)/

// 把開頭的公告和真正的介紹分開
function splitNotice(text) {
	const parts = text
		.replace(/[\u200b\ufeff]/g, '')
		.replace(/^\s*(-景點簡介-|●簡介：|【優良有效期間[^】]*】)\s*/, '')
		.replace(/^\s*\/{3,}/, '')
		.split(/(?<=。】?)(?!】)|[\r\n]+/)
		.map((part) => part.trim())
		.filter(Boolean)
	let count = 0
	while (count < parts.length && (NOTICE.test(parts[count]) || NOTICE_MARKED.test(parts[count]))) count++
	const notice = parts.slice(0, count).join(' ').replace(/[■※]\s*/g, '')
	return {
		notice: notice.length > 60 ? notice.slice(0, 58) + '…' : notice,
		intro: parts.slice(count).join(''),
	}
}

// 取前一兩句當介紹；官方只寫「無」或重複名稱時留空
function shorten(text, name) {
	const clean = text.replace(/\s+/g, ' ').replace(/^(\s*【[^】]*】)+/, '').trim()
	if (clean === '無' || clean.replace(/介紹$/, '') === name.replace(/\(.*\)$/, '')) return ''
	if (clean.length <= 60) return clean
	const end = clean.slice(0, 61).lastIndexOf('。')
	return end >= 15 ? clean.slice(0, end + 1) : clean.slice(0, 58) + '…'
}

// 不排進一日遊的景點與原因，原因會顯示在卡片上（2026-12-22 依官方介紹確認）
const NO_TRIP = {
	龜山島: '離島，需搭船並事先申請登島',
	基隆嶼: '離島，需搭船前往',
	阿姆坪薑母島: '需從阿姆坪碼頭搭船前往',
	拉魯島: '日月潭的湖中島，不開放登島',
	'拉魯島/看見拉魯平台': '官方座標標在拉魯島上，無法安排路線',
}

// 墓園類景點：抽籤和附近推薦都不主動選，但列表照常顯示，使用者仍可自己排
const NO_PICK = ['馬偕墓園', '筠園-鄧麗君墓園', '大溪陵寢', '慈湖陵寢（前慈湖）', '義塚大墓公', '新北市軍人忠靈祠(武器公園)']

// 傍晚後才適合去的景點：名稱有「夜市」「夜景」的，加上介紹以夜景為主的；排一日遊時固定放最後一站
const NIGHT = /夜市|夜景/
const NIGHT_SPOTS = ['乳姑山', '公老坪']

// 官方放錯照片的景點（檔名寫的是別的景點），不採用照片
const WRONG_PHOTOS = ['楓香巨木群公園', '仙洞坪棋盤石', '桃米生態村', '泰雅渡假村', '九份二山地震紀念園區', '鹿谷鄉農會茶葉文化館']

// 不採用的照片網址（寫其中一段就好）：官方的「找不到圖片」、失效連結，以及超過 5 MB 的原圖（2026-12-22 檢查）
const BAD_PHOTOS = [
	'notfound/miss.jpg',
	'201125103555_M0',
	'tycg.gov.tw/image/64006/',
	'trimt-nsa.gov.tw/_api/content/images/attractions/147527/',
	...'11003052 11003071 11003184 11003407 11003663 11003668 11003669 11003672 11003677 11003680 11003697 11003888 11003918 11003926 11004044 11004059 11005694'.split(' ').map((id) => `northguan-nsa.gov.tw/att/pic/${id}`),
	...'170706050748_M0 200902015345_M0 201016035223_M0 220427031850_M0'.split(' '),
	...'8e0c7afe 371e3080 69b346d9 796d2b4a 210c95ee 032f6341 57698b86'.split(' '),
]

// 取官方的第一張照片，不能用時留空，網站會改顯示類型圖示
function getPhoto(item) {
	const url = item.Images?.[0]?.URL || ''
	if (!url.startsWith('https://') || WRONG_PHOTOS.includes(item.AttractionName)) return ''
	if (BAD_PHOTOS.some((part) => url.includes(part))) return ''
	// 日月潭網站可以指定寬度，所以改要 640px 的小圖
	return url.replace('&w=0&h=0', '&w=640&h=0')
}

const raw = JSON.parse(fs.readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, ''))
const source = Array.isArray(raw) ? raw : Object.values(raw).find(Array.isArray)
const spots = []
const skipped = { region: 0, closed: 0, duplicate: 0 }

// 較新的資料先處理，重複時就會留下較新的那一筆
source.sort((a, b) => FEATURED.includes(b.AttractionName) - FEATURED.includes(a.AttractionName) || String(b.UpdateTime).localeCompare(String(a.UpdateTime)))
const byName = new Map()

for (const item of source) {
	const city = item.PostalAddress?.City
	const region = Object.keys(REGIONS).find((key) => REGIONS[key].includes(city))
	if (!region) { skipped.region++; continue }
	if (item.ServiceStatus !== 1 || CLOSED.test(item.AttractionName)) { skipped.closed++; continue }

	const name = item.AttractionName.replace(/^.{2}：/, '').replace(/_/g, '－').trim()
	const { notice, intro } = splitNotice(item.Description)
	const spot = {
		id: item.AttractionID.replace('Attraction_', ''),
		name,
		region,
		city,
		town: item.PostalAddress.Town,
		type: '',
		indoor: false,
		featured: FEATURED.includes(item.AttractionName),
		description: shorten(intro, name),
		notice,
		lat: Number(item.PositionLat.toFixed(5)),
		lon: Number(item.PositionLon.toFixed(5)),
		image: getPhoto(item),
	}
	if (NO_TRIP[name]) spot.noTrip = NO_TRIP[name]
	if (NO_PICK.includes(name)) spot.noPick = true
	if (NIGHT.test(name) || NIGHT_SPOTS.includes(name)) spot.night = true
	const same = byName.get(normalize(name)) || []
	if (same.some((s) => near(s, spot))) { skipped.duplicate++; continue }
	byName.set(normalize(name), [...same, spot])

	const has = (...codes) => codes.some((c) => (item.AttractionClasses || []).includes(c))
	spot.type = TYPE_FIX[name] || TYPE_RULES.find(([, test]) => test(name, has))[0]
	spot.indoor = !/園$/.test(name) && (INDOOR.test(name) || (spot.type === 'museum' && /館/.test(name)) || (has(14) && spot.type === 'family'))
	spots.push(spot)
}

spots.sort((a, b) => b.featured - a.featured || a.id.localeCompare(b.id))
const out = path.join(__dirname, '..', 'data', 'spots.json')
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, '[\n' + spots.map((s) => JSON.stringify(s)).join(',\n') + '\n]\n')
console.log(`完成：${spots.length} 筆，有照片 ${spots.filter((s) => s.image).length} 筆，略過`, skipped)
