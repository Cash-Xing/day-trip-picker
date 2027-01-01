// 畫面（三）：一日遊面板。每一站的時間、午餐、交通和提醒
const dayTripListEl = document.querySelector('#dayTripList')
const dayTripStatusEl = document.querySelector('#dayTripStatus')
const addStopBtn = document.querySelector('#addStopBtn')
const dayTripRouteEl = document.querySelector('#dayTripRoute')
const dayTripDateEl = document.querySelector('#dayTripDate')
const dayTripStartEl = document.querySelector('#dayTripStart')
const dayTripModeEl = document.querySelector('#dayTripMode')
const dayTripNoteEl = document.querySelector('#dayTripNote')
const switchModeBtn = document.querySelector('#switchModeBtn')

// 排不進時間表時的提醒，代號和 schedule.js 的 problem 相同
const PROBLEM_TEXTS = {
	closed: '這天公休，建議改選其他日期，或改排其他景點。',
	hours: '照這個時間過去還沒開，或關門前玩不完，請依開放時間調整。',
	order: '傍晚後才適合去，只能排在最後一站。',
	hike: '爬山最晚要 11 點出發、下午 3 點下山，照這個時間來不及，建議換一個景點。',
	late: '照這個時間會玩到 17:30 以後，時間不夠，建議刪除或換一個景點。',
}

// 一日遊的抵達和停留時間；visit 是安排好的時間，開放時間比較短時會提早結束
// stayGuess 是查不到資料，依景點類型和規模估計的，要標示出來
function createStayEl(spot, visit) {
	const stayEl = createEl('p', 'small mb-2')
	stayEl.append(createIcon('bi-hourglass-split'), ` 約 ${formatTime(visit.start)} 抵達・停留約 ${formatDuration(visit.end - visit.start)}`)
	if (spot.stayGuess) stayEl.append(createEl('span', 'text-nowrap', '（估計）'))
	return stayEl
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
