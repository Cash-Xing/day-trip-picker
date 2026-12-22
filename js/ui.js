// 畫面：負責產生卡片和狀態提示
const spotStatusEl = document.querySelector('#spotStatus')
const spotCountEl = document.querySelector('#spotCount')
const spotListEl = document.querySelector('#spotList')
const loadMoreBtn = document.querySelector('#loadMoreBtn')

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
	el.className = className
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

function createSpotCard(spot, mode) {
	const type = SPOT_TYPES[spot.type]
	const col = createEl('div', 'col-sm-6 col-lg-4')
	const card = createEl('article', 'card spot-card h-100')
	card.dataset.type = spot.type
	const body = createEl('div', 'card-body d-flex flex-column')

	const top = createEl('div', 'd-flex justify-content-between align-items-start gap-2 mb-2')
	const typeEl = createEl('p', 'spot-type mb-0')
	typeEl.append(createIcon(type.icon), ` ${type.label}`)
	top.append(typeEl)
	if (spot.featured) top.append(createEl('span', 'badge spot-badge', '精選'))

	const place = createEl('p', 'text-body-secondary small mb-2')
	place.append(createIcon('bi-geo-alt'), ` ${spot.city}${spot.town}${spot.indoor ? '・室內' : ''}`)

	const route = createEl('a', 'btn btn-outline-brand mt-auto align-self-start')
	route.href = getRouteUrl(spot, mode)
	route.target = '_blank'
	route.rel = 'noopener'
	route.setAttribute('aria-label', `${spot.name}的${mode === 'driving' ? '開車' : '大眾運輸'}路線（另開 Google 地圖）`)
	route.append(createIcon(mode === 'driving' ? 'bi-car-front' : 'bi-train-front'), ' 怎麼去')

	body.append(
		top,
		createEl('h3', 'h5 card-title fw-bold', spot.name),
		place,
		createEl('p', 'card-text', spot.description || '官方尚未提供介紹。'),
	)
	// 官方公告（例如暫停開放）要讓使用者出發前看到
	if (spot.notice) {
		const notice = createEl('p', 'spot-notice small')
		notice.append(createIcon('bi-exclamation-triangle-fill'), ` 公告：${spot.notice.replace(/^公告：/, '')}`)
		body.append(notice)
	}
	body.append(route)
	card.append(body)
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
