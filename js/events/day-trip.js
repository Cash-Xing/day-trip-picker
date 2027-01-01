// 事件（一）：一日遊面板。排一日遊、換一個、加一站、讀取車程和加入行程；畫面由 js/ui/day-trip.js 產生
const dayTripPanelEl = document.querySelector('#dayTripPanel')
const saveTripStatusEl = document.querySelector('#saveTripStatus')
let dayTrip = [] // 目前排好的一日遊，依順序排列
let daySchedule = [] // 每一站幾點到、玩到幾點，和 dayTrip 的順序相同
let isCustomTrip = false // 使用者有沒有自己換過、加過或刪過景點
let chosenSpot = null // 使用者選的或抽到的景點，不能更換；通常是第一站，夜市和夜景則是最後一站
let nearbyRestaurants = [] // 中午那一站附近的全部餐廳
let restaurantStart = 0 // 目前這一批從第幾家開始，0 是第一家

// 面板裡的切換按鈕：等於幫使用者點另一個交通方式，會觸發 main.js 裡的 change
switchModeBtn.addEventListener('click', () => {
	document.querySelector('[name="travelMode"]:not(:checked)').click()
})

// 重新產生面板；driving 是車程的結果或狀態，例如 { legs, totalMinutes }、{ isLoading: true }
function showDayTrip(driving) {
	const canAdd = dayTrip.length < MAX_STOPS && Boolean(findNextStop(dayTrip, chosenSpot, spots, getEstimate()))
	renderDayTrip(dayTrip, { chosen: chosenSpot, schedule: daySchedule, canAdd, date: tripDateInput.value, mode: getTravelMode(), ...driving })
}

// 更新一日遊：先用估計的交通時間和直線距離，開車時再去讀車程
function updateDayTrip(stops) {
	dayTrip = stops
	daySchedule = getSchedule(stops, getEstimate())
	showNotice(saveTripStatusEl, '') // 行程換了，清掉上一次的儲存提示
	const needDriving = getTravelMode() === 'driving' && stops.length > 1
	showDayTrip({ isLoading: needDriving })
	updateRestaurants()
	if (needDriving) loadDriving(stops)
}

// 更新附近餐廳：讀取時如果吃午餐的那一站換了，舊的結果就不用
async function updateRestaurants() {
	const center = getLunchStop(dayTrip, daySchedule)
	renderRestaurants(center, { isLoading: true })
	try {
		const list = getNearbyRestaurants(center, await getRestaurants())
		if (center !== getLunchStop(dayTrip, daySchedule)) return
		nearbyRestaurants = list
		restaurantStart = 0
		renderRestaurants(center, { list })
	} catch (err) {
		console.error(err)
		if (center === getLunchStop(dayTrip, daySchedule)) renderRestaurants(center, { isFailed: true })
	}
}

// 換一批：往後看 3 家，看完最後一批再回到第一批
nextRestaurantsBtn.addEventListener('click', () => {
	restaurantStart += RESTAURANT_PAGE_SIZE
	if (restaurantStart >= nearbyRestaurants.length) restaurantStart = 0
	renderRestaurants(getLunchStop(dayTrip, daySchedule), { list: nearbyRestaurants, start: restaurantStart })
})

// 讀取車程，並改成較省時的順序
async function loadDriving(stops) {
	// 等 0.4 秒再查：連續按「換一個」時只查最後一次，不會一直呼叫免費伺服器
	await new Promise((resolve) => setTimeout(resolve, 400))
	if (dayTrip !== stops) return

	const lunchStop = getLunchStop(dayTrip, daySchedule)
	let driving
	try {
		const plan = planDriving(stops, chosenSpot, await getDrivingTable(stops))
		if (dayTrip !== stops) return // 等待時行程又換了，舊的結果就不用
		dayTrip = plan.stops
		daySchedule = plan.schedule
		driving = plan
	} catch (err) {
		console.error(err)
		if (dayTrip !== stops) return
		driving = { isFailed: true }
	}

	// 重新產生後按鈕會是新的，所以先記住焦點在哪一站的哪個按鈕，再放回去
	const { action, index } = dayTripListEl.contains(document.activeElement) ? document.activeElement.dataset : {}
	showDayTrip(driving)
	if (getLunchStop(dayTrip, daySchedule) !== lunchStop) updateRestaurants() // 順序或時間變了，吃午餐的那一站也換了
	if (!action) return
	const item = dayTripListEl.children[dayTrip.indexOf(stops[index])]
	item.querySelector(`[data-action="${action}"]`).focus()
}

// 換一個、加一站：更新後把焦點移到新的那一站，方便鍵盤操作
function showNewStop(stops) {
	const newIndex = stops.findIndex((stop) => !dayTrip.includes(stop))
	if (newIndex === -1) {
		showDayTripMessages(['附近沒有其他時間合適的景點可以換了。'])
		return
	}
	isCustomTrip = true
	updateDayTrip(stops)
	dayTripListEl.children[newIndex].querySelector('button').focus()
}

// 用選的景點排好一天，並把面板捲回最上面
function startDayTrip(chosen) {
	chosenSpot = chosen
	isCustomTrip = false
	setDayStart(tripDateInput.value) // 網頁可能開很久了，所以再看一次現在幾點
	updateDayTrip(planDayTrip(chosen, spots, getEstimate()))
	document.querySelector('#dayTripBody').scrollTop = 0
}

// 排一日遊：卡片是動態產生的，所以監聽外層（事件委派），景點列表和精選輪播共用
function handlePlanClick(e) {
	const btn = e.target.closest('[data-action="plan"]')
	if (!btn) return
	planSource = e.currentTarget
	startDayTrip(spots.find((spot) => spot.id === btn.dataset.id))
}

spotListEl.addEventListener('click', handlePlanClick)
featuredListEl.addEventListener('click', handlePlanClick)

// 面板裡的「換一個」和「刪除」
dayTripListEl.addEventListener('click', (e) => {
	const btn = e.target.closest('[data-action]')
	if (!btn) return
	const index = Number(btn.dataset.index)
	if (btn.dataset.action === 'swap') {
		showNewStop(swapStop(dayTrip, index, chosenSpot, spots, getEstimate()))
	} else {
		isCustomTrip = true
		updateDayTrip(sortStops(dayTrip.filter((stop, i) => i !== index), chosenSpot, getEstimate()))
		addStopBtn.focus()
	}
})

addStopBtn.addEventListener('click', () => showNewStop(addStop(dayTrip, chosenSpot, spots, getEstimate())))

// 關閉面板後，把焦點放回「幫我決定」或原本那張卡片（切換交通方式時卡片會重新產生，Bootstrap 找不到舊按鈕）
dayTripPanelEl.addEventListener('hidden.bs.offcanvas', () => {
	if (planSource === drawBtn) {
		drawBtn.focus({ preventScroll: true })
		return
	}
	planSource.querySelector(`[data-action="plan"][data-id="${chosenSpot.id}"]`)?.focus({ preventScroll: true })
})

// 加入行程：同一組景點只存一次
document.querySelector('#saveTripBtn').addEventListener('click', () => {
	const trips = getTrips()
	const same = trips.find((trip) => isSameTrip(trip.stops, dayTrip))
	if (same) {
		showNotice(saveTripStatusEl, `這組景點已經在「我的行程」裡了，日期是 ${formatTripDate(same.date)}。`, 'warning')
		return
	}
	const trip = createTrip(dayTrip, tripDateInput.value, getTravelMode())
	if (updateTrips([...trips, trip], saveTripStatusEl)) {
		renderTrips(getTrips())
		showNotice(saveTripStatusEl, '已加入「我的行程」，關閉面板後可在頁面下方查看。')
	}
})
