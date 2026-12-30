// 把觀光署的 AttractionList.json 整理成網站用的 data/spots.json
// 用法（需要 Node.js，網站本身不會用到這支程式）：
//   node tools/build-spots.js <AttractionList.json 的路徑>
//   同一個資料夾裡要有 AttractionServiceTimeList.json（開放時間），下載的壓縮檔裡就有
// 原始檔下載：https://data.gov.tw/dataset/7777
const fs = require('fs')
const path = require('path')
const { parseHours, parseTimeTable, isClosedNow, needsBooking } = require('./parse-hours')
const { getStay, getUnmatchedStays } = require('./stay-times')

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

// 需要爬山或走山區步道的景點：早上去最好，排一日遊時只放在早上的時段
// 平地、水邊和市區的步道不算，太平山大多是搭車遊園也不算；名稱看不出來的，依介紹直接指定
const HIKE = /步道|古道|登山|縱走|稜線|巨木群|神木群|國家森林遊樂區|[山嶺]$/
const NOT_HIKE = /環湖|賞魚|觀魚|護魚|親水|水岸|海空|賞蟹|文學|觀景|天空步道|林蔭|全齡|老街溪|新街溪|圳|八連溪|龍泉溪|內溝溪|老鷹溪|四寮溪|畚箕窩溪|石壁潭|碧湖|水蛙頭|年梯|慈恩塔|楓香巨木群|三貂角|麟山鼻|12生肖|法鼓山|承天禪寺|客棧|訓練場|自行車|公園步道|漁光里|一線天|大溪慈湖|漢卿|鄭漢|軟橋|太平山/
const HIKE_SPOTS = ['太極嶺', '國旗嶺', '桃山瀑布', '大坑風景區', '溪頭自然教育園區']

function isHike(name, type) {
	if (HIKE_SPOTS.includes(name)) return true
	return ['nature', 'leisure'].includes(type) && HIKE.test(name) && !NOT_HIKE.test(name)
}

// 是否需要預約，程式判斷錯誤的直接指定（2026-12-24 依官方文字確認）
// 要事先申請才能進去的也算（2026-12-30 確認）：自然保留區、植物園和發電廠
const BOOKING_FIX = {
	利澤國際偶戲藝術村: true,
	春池綠能玻璃觀光工廠: true,
	順達窯業: true,
	東螺溪休閒農場: true,
	臺中市霧峰區桐林社區發展協會: true,
	赫威神木群: true,
	福山植物園: true,
	明潭發電廠: true,
	大觀發電廠: true,
	大甲溪發電廠: true,
	出礦坑礦場: false,
	滿燭DIY蠟燭故事館: false,
	許木農村文物館: false,
	溪湖糖廠: false,
	紙教堂新故鄉見學園區: false,
}

// 觀光署沒有提供開放時間、但很多人會去的景點，改用各館官網寫的時間（2026-12-24 查證）
// 順序是週日到週六；offFirst 是「每月第一個星期幾」不開放（1 = 星期一）
const repeat = (range, days = 7) => Array(days).fill(range)
const HOURS_FIX = {
	國立故宮博物院: { open: ['09:00-17:00', '', ...repeat('09:00-17:00', 5)] }, // npm.gov.tw
	國立海洋科技博物館: { open: ['09:00-17:00', '', ...repeat('09:00-17:00', 5)] }, // nmmst.gov.tw，觀光署的資料漏寫週一休館
	國立臺灣科學教育館: { open: ['09:00-18:00', '', ...repeat('09:00-17:00', 4), '09:00-18:00'] }, // ntsec.gov.tw，寒暑假的週一有開
	臺北市立兒童新樂園: { open: ['09:00-18:00', '', ...repeat('09:00-17:00', 4), '09:00-18:00'] }, // tcap.taipei，寒暑假的週一有開
	蘭陽博物館: { open: [...repeat('09:00-17:00', 3), '', ...repeat('09:00-17:00', 3)] }, // lym.gov.tw
	新北市立鶯歌陶瓷博物館: { open: ['09:30-18:00', ...repeat('09:30-17:00', 5), '09:30-18:00'], offFirst: 1 }, // ceramics.ntpc.gov.tw
	新北市立十三行博物館: { open: ['09:30-18:00', ...repeat('09:30-17:00', 5), '09:30-18:00'], offFirst: 1 }, // sshm.ntpc.gov.tw
	新北市立黃金博物館: { open: ['09:30-18:00', ...repeat('09:30-17:00', 5), '09:30-18:00'], offFirst: 1 }, // gep.ntpc.gov.tw
	國立臺灣博物館: { open: ['09:30-17:00', '', ...repeat('09:30-17:00', 5)] }, // ntm.gov.tw
	國立中正紀念堂: { open: repeat('09:00-18:00') }, // cksmh.gov.tw
	國立台灣美術館: { open: ['09:00-18:00', '', ...repeat('09:00-17:00', 4), '09:00-18:00'] }, // ntmofa.gov.tw
	國立自然科學博物館: { open: ['09:00-17:00', '', ...repeat('09:00-17:00', 5)] }, // nmns.edu.tw
	臺中國家歌劇院: { open: ['11:30-21:00', '', ...repeat('11:30-21:00', 5)] }, // npac-ntt.org
	'臺中綠美圖(臺中市立美術館與臺中市立圖書館)': { open: ['09:00-17:00', '', ...repeat('09:00-17:00', 4), '09:00-20:00'] }, // 美術館的時間，依開館報導
	六福村主題遊樂園: { open: repeat('09:30-17:00') }, // leofoovillage.com.tw
	麗寶樂園渡假區: { open: repeat('09:30-17:00') }, // lihpaoresort.com
	小人國: { open: ['09:30-17:00', ...repeat('09:00-16:30', 5), '09:30-17:00'] }, // 官網連不上，依多個旅遊網站一致的時間
	日月潭纜車站: { open: ['10:00-16:30', ...repeat('10:30-16:00', 5), '10:00-16:30'], offFirst: 3 }, // 依觀光署的介紹
	台北當代藝術館: { open: ['10:00-18:00', '', ...repeat('10:00-18:00', 5)], closedNotice: '館方預計 2027 年 1 月起閉館整修約 3 年，請先查詢官網。' }, // mocataipei.org.tw
	鼻頭龍洞地質公園: { closedNotice: '管制進入，只開放學術或公務目的申請。' }, // 依觀光署的介紹
	永安宮: { open: repeat('07:00-21:30') }, // 觀光署寫 06:30-9:30，晚上 9:30 漏寫成早上；改用彰化旅遊資訊網簡體版的時間（2026-12-30 查證）
}

// 開放時間：open 是週日到週六的時段；看不懂時改存官方原文 hours，讓使用者自己看
function getHours(item, name) {
	if (HOURS_FIX[name]) return HOURS_FIX[name]

	// 「休館至 114 年底」這種已經過期的公告不採用
	let text = (item.ServiceTimeInfo || '').replace(/\s+/g, ' ').trim()
	if (text === '無' || /至11[0-4][年/]/.test(text)) text = ''
	// 有些景點把開放時間寫在介紹裡
	if (!text) text = (item.Description || '').replace(/\s+/g, ' ').match(/開放時間[:：]?\s*((?:週|周|星期|夏令|每日|\d).{5,70})/)?.[1] || ''

	const open = text ? parseHours(text) : parseTimeTable(timeTables.get(item.AttractionID) || [])
	const isClosed = text !== '' && (/起整修/.test(text) || (!open && isClosedNow(text)))
	return {
		open: isClosed ? null : open,
		isEveryDay: /每日|每天|週|周|星期|平日|平假日|無休|24小時|全天|全日/.test(text), // 有沒有說明是哪幾天
		hours: open || isClosed || !text ? '' : shortenHours(text),
		closedNotice: isClosed ? `目前不開放。${shortenHours(text)}` : '',
		booking: BOOKING_FIX[name] ?? (text !== '' && needsBooking(text)),
	}
}

function shortenHours(text) {
	return text.length > 50 ? text.slice(0, 48) + '…' : text
}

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

function readList(file) {
	const raw = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
	return Array.isArray(raw) ? raw : Object.values(raw).find(Array.isArray)
}

const source = readList(process.argv[2])
const timeTables = new Map(readList(path.join(path.dirname(process.argv[2]), 'AttractionServiceTimeList.json')).map((item) => [item.AttractionID, item.ServiceTimes || []]))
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

	// 「【福興鄉｜大興飛行樂園】小小飛行員集合！…」只留下真正的名稱
	const name = item.AttractionName.replace(/^【[^】]*｜([^】]+)】.*$/, '$1').replace(/^.{2}：/, '').replace(/_/g, '－').trim()
	const { notice, intro } = splitNotice(item.Description)
	const { open, isEveryDay = true, offFirst, hours, closedNotice, booking } = getHours(item, name)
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
		notice: notice || closedNotice || '',
		lat: Number(item.PositionLat.toFixed(5)),
		lon: Number(item.PositionLon.toFixed(5)),
		image: getPhoto(item),
	}
	if (open) spot.open = open
	if (offFirst) spot.offFirst = offFirst
	if (hours) spot.hours = hours
	if (booking) spot.booking = true
	if (NO_TRIP[name]) spot.noTrip = NO_TRIP[name]
	if (NO_PICK.includes(name)) spot.noPick = true
	if (NIGHT.test(name) || NIGHT_SPOTS.includes(name)) spot.night = true
	const same = byName.get(normalize(name)) || []
	if (same.some((s) => near(s, spot))) { skipped.duplicate++; continue }
	byName.set(normalize(name), [...same, spot])

	const has = (...codes) => codes.some((c) => (item.AttractionClasses || []).includes(c))
	spot.type = TYPE_FIX[name] || TYPE_RULES.find(([, test]) => test(name, has))[0]
	spot.indoor = !/園$/.test(name) && (INDOOR.test(name) || (spot.type === 'museum' && /館/.test(name)) || (has(14) && spot.type === 'family'))
	// 展館只寫「09:00-17:00」時，常常是漏寫週一休館，所以週一改成沒寫，網站會提醒先確認
	if (spot.indoor && spot.open?.[1] && !isEveryDay) spot.open = spot.open.map((range, day) => (day === 1 ? null : range))
	if (!spot.night && isHike(name, spot.type)) spot.hike = true
	Object.assign(spot, getStay(spot, item.VisitDuration)) // stay、stayGuess
	spots.push(spot)
}

spots.sort((a, b) => b.featured - a.featured || a.id.localeCompare(b.id))
const out = path.join(__dirname, '..', 'data', 'spots.json')
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, '[\n' + spots.map((s) => JSON.stringify(s)).join(',\n') + '\n]\n')
console.log(`完成：${spots.length} 筆，有照片 ${spots.filter((s) => s.image).length} 筆，有開放時間 ${spots.filter((s) => s.open).length} 筆，停留時間有來源 ${spots.filter((s) => !s.stayGuess).length} 筆，略過`, skipped)
const unmatched = getUnmatchedStays(spots)
if (unmatched.length > 0) console.log('stay-times.js 有名稱對不到景點：', unmatched.join('、'))
