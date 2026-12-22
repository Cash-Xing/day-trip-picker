// 畫面：負責產生卡片和狀態提示
const spotStatusEl = document.querySelector('#spotStatus')
const spotCountEl = document.querySelector('#spotCount')
const spotListEl = document.querySelector('#spotList')
const loadMoreBtn = document.querySelector('#loadMoreBtn')
const dayTripListEl = document.querySelector('#dayTripList')
const dayTripStatusEl = document.querySelector('#dayTripStatus')
const addStopBtn = document.querySelector('#addStopBtn')

// 類型代號對應的中文名稱與圖示
const SPOT_TYPES = {
	nature: { label: '山海自然', icon: 'bi-tree-fill' },
	food: { label: '老街商圈', icon: 'bi-shop' },
	museum: { label: '展館藝文', icon: 'bi-bank' },
	family: { label: '樂園農場', icon: 'bi-balloon-fill' },
	culture: { label: '古蹟廟宇', icon: 'bi-building' },
	leisure: { label: '公園休閒', icon: 'bi-flower1' },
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

// 清空卡片與筆數，切換狀態前先呼叫
function clearSpots() {
	spotStatusEl.replaceChildren()
	spotListEl.replaceChildren()
	spotCountEl.textContent = ''
	loadMoreBtn.classList.add('d-none')
}

// 狀態一：載入中
function showLoading() {
	clearSpots()
	const box = createEl('div', 'text-center py-5')
	const spinner = createEl('div', 'spinner-border text-brand')
	spinner.setAttribute('aria-hidden', 'true')
	box.append(spinner, createEl('p', 'mt-3 mb-0', '景點載入中…'))
	spotStatusEl.append(box)
}

// 狀態二：查無資料
function showEmpty() {
	clearSpots()
	spotStatusEl.append(createEl('div', 'alert alert-secondary mb-0', '查無資料，找不到符合條件的景點。請換個關鍵字、地區或類型，或按「清除條件」重新找。'))
}

// 狀態三：連線失敗，附上重新載入按鈕
function showError() {
	clearSpots()
	const box = createEl('div', 'alert alert-danger d-flex flex-wrap align-items-center gap-3 mb-0')
	const retryBtn = createEl('button', 'btn btn-danger btn-sm', '重新載入')
	retryBtn.type = 'button'
	retryBtn.dataset.action = 'retry'
	box.append(createEl('span', '', '連線失敗，景點資料讀不到。請檢查網路後再試一次。'), retryBtn)
	spotStatusEl.append(box)
}

// Google 地圖路線：mode 是 transit（大眾運輸）或 driving（開車）
function getRouteUrl(spot, mode) {
	const params = new URLSearchParams({
		api: '1',
		destination: `${spot.lat},${spot.lon}`,
		travelmode: mode,
	})
	return `https://www.google.com/maps/dir/?${params}`
}

// 以下四個小工具，景點卡片和一日遊面板共用
// 景點照片：底層先放類型圖示，照片讀到了就蓋住它；讀不到就移除照片，留下圖示
function createPhotoEl(spot) {
	const photo = createEl('div', 'spot-photo')
	photo.append(createIcon(SPOT_TYPES[spot.type].icon))
	if (!spot.image) return photo

	const img = createEl('img')
	img.loading = 'lazy' // 捲到附近才下載，要寫在 src 前面
	img.alt = `${spot.name}的照片`
	img.addEventListener('error', () => img.remove())
	img.src = spot.image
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

function createNoticeEl(spot) {
	const notice = createEl('p', 'spot-notice small')
	notice.append(createIcon('bi-exclamation-triangle-fill'), ` 公告：${spot.notice.replace(/^公告：/, '')}`)
	return notice
}

function createSpotCard(spot, mode) {
	const col = createEl('div', 'col-sm-6 col-lg-4')
	const card = createEl('article', 'card spot-card h-100')
	card.dataset.type = spot.type
	const body = createEl('div', 'card-body d-flex flex-column')

	const top = createEl('div', 'd-flex justify-content-between align-items-start gap-2 mb-2')
	top.append(createTypeEl(spot))
	if (spot.featured) top.append(createEl('span', 'badge spot-badge', '精選'))

	// data-bs-toggle 讓 Bootstrap 打開面板；data-action 和 data-id 讓 main.js 知道要排哪個景點
	const planBtn = createEl('button', 'btn btn-brand')
	planBtn.type = 'button'
	planBtn.dataset.action = 'plan'
	planBtn.dataset.id = spot.id
	planBtn.dataset.bsToggle = 'offcanvas'
	planBtn.dataset.bsTarget = '#dayTripPanel'
	planBtn.setAttribute('aria-label', `排一日遊，從${spot.name}出發`)
	planBtn.append(createIcon('bi-map'), ' 排一日遊')

	const route = createEl('a', 'btn btn-outline-brand')
	route.href = getRouteUrl(spot, mode)
	route.target = '_blank'
	route.rel = 'noopener'
	route.setAttribute('aria-label', `${spot.name}的${mode === 'driving' ? '開車' : '大眾運輸'}路線（另開 Google 地圖）`)
	route.append(createIcon(mode === 'driving' ? 'bi-car-front' : 'bi-train-front'), ' 怎麼去')

	body.append(
		top,
		createEl('h3', 'h5 card-title fw-bold', spot.name),
		createPlaceEl(spot),
		createEl('p', 'card-text', spot.description || '官方尚未提供介紹。'),
	)
	// 官方公告（例如暫停開放）要讓使用者出發前看到
	if (spot.notice) body.append(createNoticeEl(spot))

	const actions = createEl('div', 'd-flex flex-wrap gap-2 mt-auto')
	actions.append(planBtn, route)
	body.append(actions)
	card.append(createPhotoEl(spot), body)
	col.append(card)
	return col
}

// 顯示前 visibleCount 個景點
function renderSpots(list, visibleCount, mode) {
	if (list.length === 0) {
		showEmpty()
		return
	}
	const visible = list.slice(0, visibleCount)
	spotStatusEl.replaceChildren()
	spotListEl.replaceChildren(...visible.map((spot) => createSpotCard(spot, mode)))
	spotCountEl.textContent = `共 ${list.length.toLocaleString()} 個景點，目前顯示 ${visible.length.toLocaleString()} 個`
	loadMoreBtn.classList.toggle('d-none', visible.length === list.length)
}

// 一日遊的其中一站：第一站是使用者選的，所以沒有更換和刪除按鈕
function createStopItem(stop, index, stops) {
	const item = createEl('li', 'day-trip-stop')
	item.dataset.type = stop.type
	item.append(
		createEl('span', 'day-trip-number', String(index + 1)),
		createTypeEl(stop),
		createEl('h3', 'h5 fw-bold mb-1', stop.name),
		createPlaceEl(stop),
		createPhotoEl(stop),
	)
	if (stop.description) item.append(createEl('p', 'mb-2', stop.description))
	if (stop.notice) item.append(createNoticeEl(stop))

	if (index > 0) {
		const actions = createEl('div', 'd-flex gap-2')
		actions.append(createStopBtn('swap', index, '換一個', stop))
		// 至少保留 2 站，所以 3 站時才能刪除
		if (stops.length > 2) actions.append(createStopBtn('remove', index, '刪除', stop))
		item.append(actions)
	}

	const next = stops[index + 1]
	if (next) {
		const distance = createEl('p', 'day-trip-distance small mb-0')
		distance.append(createIcon('bi-arrow-down'), ` 到下一站約 ${getDistance(stop, next).toFixed(1)} 公里`)
		item.append(distance)
	}
	return item
}

function createStopBtn(action, index, text, stop) {
	const btn = createEl('button', `btn btn-sm ${action === 'swap' ? 'btn-outline-brand' : 'btn-outline-secondary'}`, text)
	btn.type = 'button'
	btn.dataset.action = action
	btn.dataset.index = index
	btn.setAttribute('aria-label', `${text}：${stop.name}`)
	return btn
}

function showDayTripMessage(text) {
	dayTripStatusEl.replaceChildren(createEl('div', 'alert alert-secondary', text))
}

// 產生一日遊面板；canAdd 代表附近還有景點可以加
function renderDayTrip(stops, canAdd) {
	dayTripListEl.replaceChildren(...stops.map(createStopItem))
	dayTripStatusEl.replaceChildren()
	addStopBtn.classList.toggle('d-none', !canAdd)

	if (stops.length === 1) showDayTripMessage(`附近 ${MAX_KM} 公里內沒有合適的景點，請換一個景點當第一站。`)
	else if (stops.length < MAX_STOPS && !canAdd) showDayTripMessage(`附近合適的景點不多，只排得出 ${stops.length} 站。`)
}
