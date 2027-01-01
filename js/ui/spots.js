// 畫面（二）：找景點。景點卡片、載入中和查無資料等狀態，以及上方的天氣說明
const spotStatusEl = document.querySelector('#spotStatus')
const spotCountEl = document.querySelector('#spotCount')
const spotListEl = document.querySelector('#spotList')
const weatherStatusEl = document.querySelector('#weatherStatus')
const loadMoreBtn = document.querySelector('#loadMoreBtn')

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

// 天氣的說明或失敗提示，顯示在景點列表上方
function showWeatherStatus(text, isWarning = false) {
	weatherStatusEl.className = isWarning ? 'alert alert-warning' : 'text-body-secondary mb-1'
	weatherStatusEl.textContent = text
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
