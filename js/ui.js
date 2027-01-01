// 畫面：負責產生卡片和狀態提示
const spotStatusEl = document.querySelector('#spotStatus')
const spotCountEl = document.querySelector('#spotCount')
const spotListEl = document.querySelector('#spotList')
const drawStatusEl = document.querySelector('#drawStatus')
const weatherStatusEl = document.querySelector('#weatherStatus')
const loadMoreBtn = document.querySelector('#loadMoreBtn')
const dayTripListEl = document.querySelector('#dayTripList')
const dayTripStatusEl = document.querySelector('#dayTripStatus')
const addStopBtn = document.querySelector('#addStopBtn')
const dayTripRouteEl = document.querySelector('#dayTripRoute')
const dayTripDateEl = document.querySelector('#dayTripDate')
const dayTripStartEl = document.querySelector('#dayTripStart')
const dayTripModeEl = document.querySelector('#dayTripMode')
const dayTripNoteEl = document.querySelector('#dayTripNote')
const switchModeBtn = document.querySelector('#switchModeBtn')
const restaurantStatusEl = document.querySelector('#restaurantStatus')
const restaurantListEl = document.querySelector('#restaurantList')
const nextRestaurantsBtn = document.querySelector('#nextRestaurantsBtn')
const moreRestaurantsEl = document.querySelector('#moreRestaurants')
const restaurantNoteEl = document.querySelector('#restaurantNote')

const saveTripStatusEl = document.querySelector('#saveTripStatus')
const tripStatusEl = document.querySelector('#tripStatus')
const tripListEl = document.querySelector('#tripList')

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

// 排不進時間表時的提醒，代號和 schedule.js 的 problem 相同
const PROBLEM_TEXTS = {
	closed: '這天公休，建議改選其他日期，或改排其他景點。',
	hours: '照這個時間過去還沒開，或關門前玩不完，請依開放時間調整。',
	order: '傍晚後才適合去，只能排在最後一站。',
	hike: '爬山最晚要 11 點出發、下午 3 點下山，照這個時間來不及，建議換一個景點。',
	late: '照這個時間會玩到 17:30 以後，時間不夠，建議刪除或換一個景點。',
}

// 餐廳的熱門標籤：各用不同的圖示和顏色（顏色寫在 style.css）
const RESTAURANT_TAGS = {
	得獎推薦: { icon: 'bi-trophy-fill', className: 'tag-award' },
	老字號: { icon: 'bi-clock-history', className: 'tag-classic' },
	排隊人氣: { icon: 'bi-fire', className: 'tag-popular' },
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
	spotStatusEl.append(createEl('p', 'empty-box p-4 mb-0', '查無資料，找不到符合條件的景點。請換個關鍵字、地區或類型，或按「清除條件」重新找。'))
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

// 一日遊的抵達和停留時間；visit 是安排好的時間，開放時間比較短時會提早結束
// stayGuess 是查不到資料，依景點類型和規模估計的，要標示出來
function createStayEl(spot, visit) {
	const stayEl = createEl('p', 'small mb-2')
	stayEl.append(createIcon('bi-hourglass-split'), ` 約 ${formatTime(visit.start)} 抵達・停留約 ${formatDuration(visit.end - visit.start)}`)
	if (spot.stayGuess) stayEl.append(createEl('span', 'text-nowrap', '（估計）'))
	return stayEl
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

// 天氣的說明或失敗提示，顯示在景點列表上方
function showWeatherStatus(text, isWarning = false) {
	weatherStatusEl.className = isWarning ? 'alert alert-warning' : 'text-body-secondary mb-1'
	weatherStatusEl.textContent = text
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
// data-bs-toggle 讓 Bootstrap 打開面板；data-action 和 data-id 讓 main.js 知道要排哪個景點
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

// 這天適不適合去：當天公休，或天氣的推薦等級；有官方公告或還沒讀到天氣時不顯示
function createVerdictEl(spot) {
	if (isClosedToday(spot)) return createBadgeEl(`${spot.today.dayName}公休`, 'bi-door-closed-fill', 'bad')
	const level = spot.weather?.level
	return level ? createBadgeEl(WEATHER_LEVELS[level].label, WEATHER_LEVELS[level].icon, level) : ''
}

// 車票上的欄位：小字是名稱，大字是數值；還沒讀到天氣時只有停留時間
function createFactsEl({ weather, stay, stayGuess }) {
	const facts = createEl('dl', 'ticket-facts')
	const addFact = (name, value) => {
		const fact = createEl('div')
		fact.append(createEl('dt', '', name), createEl('dd', '', value))
		facts.append(fact)
	}
	if (weather) {
		addFact('降雨機率', `${weather.rain}%`)
		// 像素冒險風格會在這一格畫體力條，--rain 是長度
		facts.firstElementChild.className = 'fact-rain'
		facts.style.setProperty('--rain', `${weather.rain}%`)
		addFact('最高溫', `${Math.round(weather.temp)}°C`)
	}
	addFact(stayGuess ? '停留（估計）' : '停留', formatDuration(stay))
	return facts
}

function createSpotCard(spot, mode) {
	const top = createEl('div', 'd-flex flex-wrap justify-content-between align-items-center gap-2')
	top.append(createTypeEl(spot))
	if (spot.featured) top.append(createEl('span', 'badge spot-badge', '精選'))

	const infoItems = [
		top,
		createNameEl(spot),
		createPlaceEl(spot),
		createEl('p', 'spot-coord', `北緯 ${spot.lat.toFixed(4)}°　東經 ${spot.lon.toFixed(4)}°`), // 登山地圖風格才會顯示
		createFactsEl(spot),
		isClosedToday(spot) ? '' : createHoursEl(spot), // 公休已經寫在照片上了
		createEl('p', 'mb-2', spot.description || '官方尚未提供介紹。'),
	]
	// 官方公告（例如暫停開放）要讓使用者出發前看到
	if (spot.notice) infoItems.push(createNoticeEl(spot))

	const buttons = [createRouteLink('btn btn-outline-brand', '怎麼去', mode, getRouteUrl([spot], mode), `${spot.name}的${MODE_NAMES[mode]}路線`)]
	// 要搭船的離島等景點不排一日遊，改成說明原因
	if (spot.noTrip) {
		const reason = createEl('p', 'text-body-secondary small mb-2')
		reason.append(createIcon('bi-info-circle'), ` 不排入一日遊：${spot.noTrip}`)
		infoItems.push(reason)
	} else {
		buttons.unshift(createPlanBtn(spot, 'btn btn-accent')) // 排在最前面
	}

	const ticket = createTicketEl(infoItems, buttons)
	ticket.classList.add('spot-card', 'h-100')
	ticket.dataset.type = spot.type
	ticket.prepend(createPhotoEl(spot, SPOT_TYPES[spot.type].icon))
	ticket.append(createVerdictEl(spot)) // 放在名稱後面，螢幕閱讀器才知道是在說哪個景點；畫面上用 CSS 移到照片上
	const col = createEl('div', 'col-sm-6 col-lg-4')
	col.append(ticket)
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

// 兩站之間：開車顯示查到的車程（leg）；大眾運輸或讀不到車程時，顯示估計的時間（travel）和直線距離
function createLegEl(stop, next, { travel, leg, mode, isLoading }) {
	const legEl = createEl('p', 'day-trip-leg small mb-0')
	const km = getDistance(stop, next)
	const isWalk = km <= WALK_KM // 很近的用走的，和 schedule.js 估計時間的方式相同
	let how = mode === 'driving' ? '開車' : '搭車'
	if (isWalk) how = '走路'

	let text = `${how}到下一站約 ${formatDuration(travel)}（估計），直線 ${km.toFixed(1)} 公里`
	if (leg) text = `開車到下一站約 ${formatDuration(leg.minutes)}（${leg.km.toFixed(1)} 公里），停車另留 ${PARKING_MINUTES} 分鐘`
	else if (isLoading) text += '，車程計算中…'
	legEl.append(createIcon('bi-arrow-down'), ` ${text}`)

	// Google 的大眾運輸路線不能有中途點，所以每一段各給一個連結；很近的改看步行路線
	// d-inline-block：放不下時整個連結一起換到下一行，不會從中間斷開
	if (mode === 'transit') {
		const fromTo = `從${stop.name}到${next.name}`
		const link = isWalk
			? createMapLink('d-inline-block', '怎麼走', 'bi-person-walking', getRouteUrl([next], 'walking', stop), `${fromTo}的步行路線`)
			: createRouteLink('d-inline-block', '怎麼搭車', mode, getRouteUrl([next], mode, stop), `${fromTo}的大眾運輸路線`)
		legEl.append(' ', link)
	}
	return legEl
}

// 午餐，按連結會捲到面板下方的餐廳推薦；place 是在哪裡吃，spacing 是和下面內容的距離
function createLunchEl({ lunchAt }, place, spacing = 'mb-0') {
	const lunchEl = createEl('p', `day-trip-lunch small ${spacing}`)
	const link = createEl('a', 'd-inline-block', '看附近餐廳')
	link.href = '#restaurantsTitle'
	lunchEl.append(createIcon('bi-fork-knife'), ` 約 ${formatTime(lunchAt)} 在${place}附近吃午餐，留 ${formatDuration(LUNCH_MINUTES)} `, link)
	return lunchEl
}

// 一日遊的其中一站：chosen 是使用者選的景點，所以沒有更換和刪除按鈕
function createStopItem(stop, index, stops, { chosen, mode, schedule, legs, isLoading }) {
	const item = createEl('li', 'day-trip-stop')
	const visit = schedule[index]
	item.dataset.type = stop.type
	item.append(
		createEl('span', 'day-trip-number', String(index + 1)),
		createTypeEl(stop),
		createEl('h3', 'h5 fw-bold mb-1', stop.name),
		createPlaceEl(stop),
		// 中午才出門的，第一站就要先吃午餐再進去；前面沒有別的站，所以寫在抵達時間的上面
		index === 0 && visit.lunch === 'before' ? createLunchEl(visit, '這裡', 'mb-3') : '',
		isClosedToday(stop) ? '' : createStayEl(stop, visit),
		createHoursEl(stop, true),
		createWeatherEl(stop),
	)
	// 使用者自己選的景點可能當天沒開；換了交通方式或查到實際車程後，也可能變成時間不夠
	if (visit.problem) item.append(createWarningEl(PROBLEM_TEXTS[visit.problem]))
	item.append(createPhotoEl(stop, SPOT_TYPES[stop.type].icon))
	if (stop.description) item.append(createEl('p', 'mb-2', stop.description))
	if (stop.notice) item.append(createNoticeEl(stop))
	if (isEvening(stop)) {
		const nightEl = createEl('p', 'small mb-2')
		nightEl.append(createIcon('bi-moon-stars'), ' 傍晚後比較適合，所以排在最後一站。')
		item.append(nightEl)
	}

	if (stop.hike) {
		const hikeEl = createEl('p', 'small mb-2')
		hikeEl.append(createIcon('bi-sunrise'), ' 要爬山或走山區步道，早上去最好，所以排在前面。')
		item.append(hikeEl)
	}

	if (visit.lunch === 'inside') {
		const insideEl = createEl('p', 'small mb-2')
		insideEl.append(createIcon('bi-fork-knife'), stop.hike ? ' 會走過中午，記得帶午餐。' : ' 會玩過中午，午餐在裡面吃。')
		item.append(insideEl)
	}

	if (index === 0) {
		item.append(createRouteLink('btn btn-sm btn-outline-brand mb-2', '怎麼去第一站', mode, getRouteUrl([stop], mode), `到${stop.name}的${MODE_NAMES[mode]}路線`))
	}
	if (stop !== chosen) {
		const actions = createEl('div', 'd-flex gap-2')
		actions.append(createStopBtn('swap', index, '換一個', stop))
		// 至少保留 2 站，所以 3 站以上才能刪除
		if (stops.length > 2) actions.append(createStopBtn('remove', index, '刪除', stop))
		item.append(actions)
	}

	// 玩完接著吃的午餐放在交通前面，到下一站先吃的放在交通後面
	const next = stops[index + 1]
	const nextVisit = schedule[index + 1]
	if (visit.lunch === 'after') item.append(createLunchEl(visit, '這裡'))
	if (next) item.append(createLegEl(stop, next, { travel: nextVisit.travel, leg: legs?.[index], mode, isLoading }))
	if (nextVisit?.lunch === 'before') item.append(createLunchEl(nextVisit, '下一站'))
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

// 面板下方的提示，可以一次放好幾則
function showDayTripMessages(texts) {
	dayTripStatusEl.replaceChildren(...texts.map((text) => createEl('div', 'alert alert-secondary', text)))
}

// 產生一日遊面板
// chosen：使用者選的景點；schedule：每一站的時間；canAdd：還有時間和景點可以加；date：出發日期；mode：交通方式
// legs、totalMinutes：各段與全部車程，還沒讀到時沒有值；isCompared：有沒有比較過不同走法
// farStops：車子開不到的景點；isLoading：車程讀取中；isFailed：車程讀取失敗
function renderDayTrip(stops, { chosen, schedule, canAdd, date, mode, legs, totalMinutes, isCompared, farStops = [], isLoading, isFailed }) {
	dayTripListEl.replaceChildren(...stops.map((stop, i) => createStopItem(stop, i, stops, { chosen, mode, schedule, legs, isLoading })))
	addStopBtn.classList.toggle('d-none', !canAdd)
	dayTripDateEl.textContent = formatTripDate(date)
	// 今天比 9 點晚出門時，說明第一站的時間是怎麼來的
	dayTripStartEl.textContent = dayStart > DAY_START ? `，從現在的時間開始排，先留 ${formatDuration(GO_OUT_MINUTES)}準備和出門` : ''
	dayTripModeEl.textContent = MODE_NAMES[mode]
	switchModeBtn.textContent = `改成${mode === 'driving' ? MODE_NAMES.transit : MODE_NAMES.driving}`

	const messages = farStops.map((stop) => `${stop.name}離道路超過 1 公里，車程只算到最近的道路，之後要步行。`)
	if (stops.length === 1 && stops[0].stay >= LONG_STAY) messages.push('這裡要玩比較久，所以這天只排這一站。')
	else if (stops.length === 1) messages.push(`附近 ${MAX_KM} 公里內沒有時間合適的景點，請換一個景點或日期再排一次。`)
	else if (stops.length < MAX_STOPS && !canAdd) messages.push(`依時間和附近的景點，這天最多排 ${stops.length} 站。`)
	if (stops.some(isBadWeather)) messages.push('這天有些景點很可能下雨。標示「不建議」的，建議換成其他景點，或改選其他日期。')
	if (isFailed) messages.push('車程暫時讀不到，先用直線距離估計時間（含停車）。行程和 Google 地圖路線仍可使用。')
	showDayTripMessages(messages)

	// 開車可以放中途點，所以整天只要一個連結
	dayTripRouteEl.classList.toggle('d-none', mode !== 'driving' || stops.length === 1)
	if (stops.length > 1) dayTripRouteEl.href = getDayRouteUrl(stops)

	dayTripNoteEl.textContent = legs
		? `站與站之間開車共約 ${formatDuration(totalMinutes)}${isCompared ? '，已排成較省時的順序' : ''}。車程不含即時路況，實際可能更久。`
		: '站與站之間的時間是依直線距離估計的，出發前請再查路線。'
	dayTripNoteEl.textContent += '標示「估計」的停留時間，是依景點類型和規模推算的。開放時間是每週固定的時段，國定假日和臨時公休可能不同，出發前請先確認。'
}

// 熱門標籤：圖示加文字，不只靠顏色分辨
function createTagEl(tag) {
	const { icon, className } = RESTAURANT_TAGS[tag]
	const tagEl = createEl('span', `badge fw-normal ${className}`)
	tagEl.append(createIcon(icon), ` ${tag}`)
	return tagEl
}

// 地址和營業時間：用 HTML 內建的 details，按「詳細」才展開，不用另外寫 JavaScript
function createDetailEl(restaurant) {
	const detail = createEl('details', 'small')
	const summary = createEl('summary', '', '詳細')
	summary.setAttribute('aria-label', `詳細：${restaurant.name}的地址與營業時間`)
	detail.append(
		summary,
		createEl('p', 'mb-1', `地址：${restaurant.address}`),
		createEl('p', 'mb-1', `營業時間：${restaurant.hours || '官方未提供'}`),
	)
	return detail
}

// 其中一家餐廳：左邊照片，右邊店名、標籤、類型、距離和一句介紹
function createRestaurantItem(restaurant) {
	const item = createEl('li', 'restaurant d-flex gap-3')
	const body = createEl('div', 'restaurant-body')
	body.append(createEl('h4', 'h6 fw-bold mb-1', restaurant.name))

	if (restaurant.tags.length > 0) {
		const tags = createEl('div', 'd-flex flex-wrap gap-1 mb-1')
		tags.append(...restaurant.tags.map(createTagEl))
		body.append(tags)
	}
	const distance = `約 ${restaurant.km.toFixed(1)} 公里`
	body.append(createEl('p', 'small mb-1', restaurant.type ? `${restaurant.type}・${distance}` : distance))
	if (restaurant.intro) body.append(createEl('p', 'small text-body-secondary mb-1', restaurant.intro))

	const url = getMapSearchUrl(`${restaurant.name} ${restaurant.address}`)
	const actions = createEl('div', 'd-flex flex-wrap column-gap-3')
	actions.append(createDetailEl(restaurant), createMapLink('small', '看評分與位置', 'bi-geo-alt', url, `${restaurant.name}的評分與位置`))
	body.append(actions)
	item.append(createPhotoEl(restaurant, 'bi-fork-knife'), body)
	return item
}

// 附近餐廳區塊；center 是當作中心的那一站
// list 是附近的全部餐廳，從第 start 家開始顯示一批；isLoading：讀取中；isFailed：讀取失敗
// 沒有餐廳時，仍可用下方連結在 Google 地圖找
function renderRestaurants(center, { list = [], start = 0, isLoading, isFailed }) {
	const visible = list.slice(start, start + RESTAURANT_PAGE_SIZE)
	const canChange = list.length > RESTAURANT_PAGE_SIZE
	let text = `「${center.name}」${RESTAURANT_KM} 公里內有 ${list.length} 家`
	if (canChange) text += `，目前是第 ${start + 1}${visible.length > 1 ? `–${start + visible.length}` : ''} 家`
	text += list.length > 1 ? '。熱門的排前面，距離是直線距離。' : '。距離是直線距離。'
	if (isLoading) text = '餐廳讀取中…'
	else if (isFailed) text = '餐廳資料暫時讀不到，可以先在 Google 地圖找。'
	else if (list.length === 0) text = `官方資料裡，「${center.name}」${RESTAURANT_KM} 公里內沒有餐廳，可以在 Google 地圖找。`

	restaurantStatusEl.textContent = text
	restaurantListEl.replaceChildren(...visible.map(createRestaurantItem))
	nextRestaurantsBtn.classList.toggle('d-none', !canChange)
	restaurantNoteEl.classList.toggle('d-none', list.length === 0) // 沒有餐廳時，不用說明標籤
	moreRestaurantsEl.href = getMapSearchUrl(`${center.city}${center.town} ${center.name} 附近餐廳`)
}

// 行程日期，例如 2026/12/25（週五）
function formatTripDate(date) {
	if (!date) return '日期未定'
	return new Date(`${date}T00:00:00`).toLocaleDateString('zh-TW', { year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short' })
}

// 行程裡的其中一站：大眾運輸每一段各給一個連結；開車只有第一站，之後是整天一個連結（在 createTripCard）
function createTripStopEl(stop, index, { stops, mode }) {
	const item = createEl('li', 'trip-stop')
	item.dataset.type = stop.type
	item.append(createEl('strong', '', stop.name), createEl('span', 'text-body-secondary small', ` ${stop.city}${stop.town} `))
	if (mode === 'transit' || index === 0) {
		const previous = stops[index - 1]
		const label = `${previous ? `從${previous.name}` : ''}到${stop.name}的${MODE_NAMES[mode]}路線`
		item.append(createRouteLink('small d-inline-block text-brand', mode === 'driving' ? '怎麼去' : '怎麼搭車', mode, getRouteUrl([stop], mode, previous), label))
	}
	return item
}

// 備註：輸入時由 main.js 自動儲存
function createNoteEl(trip) {
	const box = createEl('div', 'mb-2')
	const label = createEl('label', 'form-label small', '備註（自動儲存）')
	const input = createEl('textarea', 'form-control')
	input.id = `note-${trip.id}`
	input.rows = 2
	input.maxLength = 200
	input.placeholder = '例如：集合時間、要帶的東西'
	input.value = trip.note
	input.dataset.action = 'note'
	label.htmlFor = input.id
	box.append(label, input)
	return box
}

// 票根上的戳章：按一下蓋上，再按一次取消。勾選框用 Bootstrap 的 .btn-check 藏起來，看到的圓圈是它的 label
function createStampEl({ id, date, visited }) {
	const box = createEl('div', 'my-auto mw-100') // 票根比較高時戳章放在中間，票根太窄時戳章會跟著縮小
	const input = createEl('input', 'btn-check')
	input.type = 'checkbox'
	input.id = `visited-${id}`
	input.checked = visited
	input.dataset.action = 'visited'
	const label = createEl('label', 'trip-stamp')
	label.htmlFor = input.id
	label.append(createEl('strong', '', visited ? '去過了' : '去過了？'), createEl('small', '', visited ? date.replaceAll('-', '.') : '按這裡蓋章'))
	box.append(input, label)
	return box
}

function createTripCard(trip) {
	const dateText = formatTripDate(trip.date)
	const modeEl = createEl('p', 'text-brand fw-bold mb-0')
	modeEl.append(createIcon(MODE_ICONS[trip.mode]), ` ${MODE_NAMES[trip.mode]}`)
	const stops = createEl('ol', 'list-unstyled mb-0')
	stops.append(...trip.stops.map((stop, i) => createTripStopEl(stop, i, trip)))

	const infoItems = [modeEl, createEl('h3', 'ticket-name', dateText), stops]
	if (trip.mode === 'driving' && trip.stops.length > 1) {
		infoItems.push(createRouteLink('btn btn-sm btn-outline-brand mb-3', '看整天路線', trip.mode, getDayRouteUrl(trip.stops), `${dateText}的整天開車路線`))
	}
	infoItems.push(createNoteEl(trip))

	const deleteBtn = createEl('button', 'btn btn-sm btn-outline-secondary flex-grow-0', '刪除')
	deleteBtn.type = 'button'
	deleteBtn.dataset.action = 'delete'
	deleteBtn.setAttribute('aria-label', `刪除 ${dateText} 的行程`)

	const ticket = createTicketEl(infoItems, [createStampEl(trip), deleteBtn])
	ticket.classList.add('ticket-wide', 'trip-card', 'h-100')
	ticket.dataset.id = trip.id // main.js 用來知道要改哪一筆行程
	const col = createEl('div', 'col-lg-6')
	col.append(ticket)
	return col
}

// 我的行程：依日期由近到遠，日期未定的放最後
function renderTrips(trips) {
	if (trips.length === 0) {
		const empty = createEl('div', 'col-12')
		empty.append(createEl('p', 'empty-box p-4 mb-0', '還沒有行程。排好一日遊後，按「加入行程」就會放在這裡。'))
		tripListEl.replaceChildren(empty)
		return
	}
	const getDate = (trip) => trip.date || '9999'
	const sorted = [...trips].sort((a, b) => getDate(a).localeCompare(getDate(b)))
	tripListEl.replaceChildren(...sorted.map(createTripCard))
}

// 「我的行程」和「加入行程」的提示共用；沒有文字時隱藏
function showNotice(el, text, type = 'success') {
	el.className = text ? `alert alert-${type} mt-3` : ''
	el.textContent = text
}
