// 畫面（一）：各區共用的小工具，例如建立元素、Google 地圖連結、時間的寫法和車票。要放在其他畫面檔案的前面

const MODE_NAMES = { transit: '大眾運輸', driving: '開車' }
const MODE_ICONS = { transit: 'bi-train-front', driving: 'bi-car-front' }

// 類型代號對應的中文名稱與圖示
const SPOT_TYPES = {
	nature: { label: '山海自然', icon: 'bi-tree-fill' },
	food: { label: '老街商圈', icon: 'bi-shop' },
	museum: { label: '展館藝文', icon: 'bi-bank' },
	family: { label: '樂園農場', icon: 'bi-balloon-fill' },
	culture: { label: '古蹟廟宇', icon: 'bi-building' },
	leisure: { label: '公園休閒', icon: 'bi-flower1' },
}

// 天氣推薦等級：圖示加文字，不只靠顏色分辨（顏色寫在 style.css）
const WEATHER_LEVELS = {
	good: { label: '推薦', icon: 'bi-hand-thumbs-up-fill' },
	rainy: { label: '推薦，適合雨天', icon: 'bi-house-door-fill' },
	ok: { label: '可前往', icon: 'bi-check-lg' },
	umbrella: { label: '可前往，記得帶傘', icon: 'bi-umbrella-fill' },
	bad: { label: '不建議', icon: 'bi-cloud-rain-heavy-fill' },
}

// 建立元素的小工具：文字一律用 textContent，外部資料裡就算有 HTML 也不會被執行
function createEl(tag, className, text) {
	const el = document.createElement(tag)
	if (className) el.className = className
	if (text) el.textContent = text
	return el
}

function createIcon(name) {
	const icon = createEl('i', `bi ${name}`)
	icon.setAttribute('aria-hidden', 'true')
	return icon
}

// Google 地圖路線：mode 是 transit（大眾運輸）或 driving（開車）
// stops 是依序要去的地方，最後一個當目的地，其他當中途點；沒給 origin 就從使用者的位置出發
function getRouteUrl(stops, mode, origin) {
	const toPoint = (spot) => `${spot.lat},${spot.lon}`
	const params = new URLSearchParams({
		api: '1',
		destination: toPoint(stops.at(-1)),
		travelmode: mode,
	})
	if (origin) params.set('origin', toPoint(origin))
	if (stops.length > 1) params.set('waypoints', stops.slice(0, -1).map(toPoint).join('|'))
	return `https://www.google.com/maps/dir/?${params}`
}

// 整天的開車路線：從第一站開始，這樣 5 站時中途點剛好 3 個，是手機版 Google 地圖的上限
function getDayRouteUrl(stops) {
	return getRouteUrl(stops.slice(1), 'driving', stops[0])
}

// 在 Google 地圖搜尋，可以看到評分、照片和最新營業時間
function getMapSearchUrl(query) {
	return `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query })}`
}

// 開啟 Google 地圖的連結；label 是給螢幕閱讀器聽的完整說明
function createMapLink(className, text, icon, url, label) {
	const link = createEl('a', className)
	link.href = url
	link.target = '_blank'
	link.rel = 'noopener'
	link.setAttribute('aria-label', `${label}（另開 Google 地圖）`)
	link.append(createIcon(icon), ` ${text}`)
	return link
}

// 路線連結：依交通方式換圖示
function createRouteLink(className, text, mode, url, label) {
	return createMapLink(className, text, MODE_ICONS[mode], url, label)
}

// 超過 60 分鐘改用小時，例如 70 → 1 小時 10 分鐘；一天以上改用天
function formatDuration(minutes) {
	if (minutes >= 24 * 60) return `${Math.round(minutes / (24 * 60))} 天`
	const hours = Math.floor(minutes / 60)
	if (hours === 0) return `${minutes} 分鐘`
	return minutes % 60 === 0 ? `${hours} 小時` : `${hours} 小時 ${minutes % 60} 分鐘`
}

// 從 0 點開始的分鐘數換回時間，例如 570 → 09:30
function formatTime(minutes) {
	const pad = (number) => String(number).padStart(2, '0')
	return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`
}

// 行程日期，例如 2026/12/25（週五）
function formatTripDate(date) {
	if (!date) return '日期未定'
	return new Date(`${date}T00:00:00`).toLocaleDateString('zh-TW', { year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short' })
}

// 以下的小工具，景點卡片和一日遊面板共用
// 照片（餐廳也會用到）：底層先放圖示，照片讀到了就蓋住它；讀不到就移除照片，留下圖示
function createPhotoEl({ name, image }, icon) {
	const photo = createEl('div', 'spot-photo')
	photo.append(createIcon(icon))
	if (!image) return photo

	const img = createEl('img')
	img.loading = 'lazy' // 捲到附近才下載，要寫在 src 前面
	img.alt = `${name}的照片`
	img.addEventListener('error', () => img.remove())
	img.src = image
	photo.append(img)
	return photo
}

function createTypeEl(spot) {
	const type = SPOT_TYPES[spot.type]
	const typeEl = createEl('p', 'spot-type mb-0')
	typeEl.append(createIcon(type.icon), ` ${type.label}`)
	return typeEl
}

function createPlaceEl(spot) {
	const place = createEl('p', 'text-body-secondary small mb-2')
	place.append(createIcon('bi-geo-alt'), ` ${spot.city}${spot.town}${spot.indoor ? '・室內' : ''}`)
	return place
}

// 天氣：推薦等級、降雨機率和最高溫；還沒讀到天氣時不顯示
function createWeatherEl({ weather }) {
	if (!weather) return ''
	const weatherEl = createEl('p', 'small mb-2')
	if (weather.level) {
		const { label, icon } = WEATHER_LEVELS[weather.level]
		weatherEl.append(createBadgeEl(label, icon, weather.level), ' ')
	}
	weatherEl.append(`降雨機率 ${weather.rain}%・最高 ${Math.round(weather.temp)}°C`)
	return weatherEl
}

// 圖示加文字的標籤，顏色和天氣推薦等級相同
function createBadgeEl(text, icon, level) {
	const badge = createEl('span', `badge fw-normal weather-${level}`)
	badge.append(createIcon(icon), ` ${text}`)
	return badge
}

// 當天的開放時間；官方沒有提供時，一日遊（isTrip）會提醒要先確認，景點卡片則不顯示
function createHoursEl(spot, isTrip = false) {
	const { dayName, text, mayBeClosed } = spot.today
	const hoursEl = createEl('p', 'small mb-2')
	let hours = ''
	if (text === '00:00-24:00') hours = `${dayName}全天開放`
	else if (text) hours = `${dayName} ${text.replaceAll('-', '–')} 開放`
	else if (text === null && spot.hours) hours = `開放時間：${spot.hours}`
	else if (mayBeClosed) hours = '很多展館週一休館，請先確認'
	else if (text === null && isTrip) hours = '官方未提供開放時間，請先確認'

	if (isClosedToday(spot)) hoursEl.append(createBadgeEl(`${dayName}公休`, 'bi-door-closed-fill', 'bad'), ' ')
	else if (hours) hoursEl.append(createIcon('bi-clock'), ` ${hours} `)
	if (spot.booking) hoursEl.append(createBadgeEl('需先預約', 'bi-telephone-fill', 'ok'))
	return hoursEl.hasChildNodes() ? hoursEl : ''
}

// 出發前要注意的事，例如官方公告、當天公休
function createWarningEl(text) {
	const warning = createEl('p', 'spot-notice small')
	warning.append(createIcon('bi-exclamation-triangle-fill'), ` ${text}`)
	return warning
}

function createNoticeEl(spot) {
	return createWarningEl(`公告：${spot.notice.replace(/^公告：/, '')}`)
}

// 「排一日遊」按鈕：景點卡片和精選輪播共用
// data-bs-toggle 讓 Bootstrap 打開面板；data-action 和 data-id 讓 events/day-trip.js 知道要排哪個景點
function createPlanBtn(spot, className) {
	const planBtn = createEl('button', className)
	planBtn.type = 'button'
	planBtn.dataset.action = 'plan'
	planBtn.dataset.id = spot.id
	planBtn.dataset.bsToggle = 'offcanvas'
	planBtn.dataset.bsTarget = '#dayTripPanel'
	planBtn.setAttribute('aria-label', `排一日遊：${spot.name}`)
	planBtn.append(createIcon('bi-map'), ' 排一日遊')
	return planBtn
}

// 車票上的景點名稱：「9-1號」這種編號用 text-nowrap 包起來，才不會從中間斷成兩行
function createNameEl(spot) {
	const nameEl = createEl('h3', 'ticket-name')
	// 規則加上括號，切開後會留著編號：['大坑9號及', '9-1號', '登山步道']，索引是奇數的就是編號
	const parts = spot.name.split(/(\w+-\w+號?)/)
	nameEl.append(...parts.map((part, i) => (i % 2 === 1 ? createEl('span', 'text-nowrap', part) : part)))
	return nameEl
}

// 車票：景點卡片、精選輪播和我的行程共用。infoItems 放票面的資訊，stubItems 放虛線另一邊的票根
function createTicketEl(infoItems, stubItems) {
	const ticket = createEl('article', 'ticket')
	const info = createEl('div', 'ticket-info')
	info.append(...infoItems)
	const stub = createEl('div', 'ticket-stub')
	stub.append(...stubItems)
	ticket.append(info, stub)
	return ticket
}

// 「我的行程」和「加入行程」的提示共用；沒有文字時隱藏
function showNotice(el, text, type = 'success') {
	el.className = text ? `alert alert-${type} mt-3` : ''
	el.textContent = text
}
