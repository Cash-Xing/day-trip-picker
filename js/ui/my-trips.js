// 畫面（五）：我的行程。行程卡片、備註和戳章
const tripListEl = document.querySelector('#tripList')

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

// 備註：輸入時由 events/my-trips.js 自動儲存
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
	ticket.dataset.id = trip.id // events/my-trips.js 用來知道要改哪一筆行程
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
