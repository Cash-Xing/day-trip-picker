// 輪播：用 Swiper 左右滑動精選景點；Swiper 沒載入時不顯示這一區，下方的景點列表仍可使用
const featuredEl = document.querySelector('#featured')
const featuredListEl = document.querySelector('#featuredList')
let featuredSwiper = null

// 內容比列表的卡片精簡，只放照片、名稱、地點和天氣
function createFeaturedSlide(spot) {
	const slide = createEl('div', 'swiper-slide')
	const card = createEl('article', 'card spot-card h-100')
	card.dataset.type = spot.type
	const body = createEl('div', 'card-body d-flex flex-column')
	const planBtn = createPlanBtn(spot, 'btn btn-sm btn-outline-brand align-self-start mt-auto')
	body.append(createTypeEl(spot), createEl('h3', 'h6 fw-bold mt-1 mb-1', spot.name), createPlaceEl(spot), createWeatherEl(spot), planBtn)
	card.append(createPhotoEl(spot, SPOT_TYPES[spot.type].icon), body)
	slide.append(card)
	return slide
}

// 內容換了就重新建立輪播，回到第一張，「第幾個」的朗讀文字也才會正確
function renderFeatured(list) {
	const canShow = Boolean(window.Swiper) && list.length > 0
	featuredEl.classList.toggle('d-none', !canShow)
	if (!canShow) return

	featuredSwiper?.destroy()
	featuredListEl.replaceChildren(...list.map(createFeaturedSlide))
	featuredSwiper = new Swiper('#featuredSwiper', {
		slidesPerView: 'auto', // 卡片寬度寫在 style.css
		slidesPerGroupAuto: true, // 按一次箭頭，換掉目前看得到的那幾張
		spaceBetween: 16,
		breakpoints: { 1200: { slidesPerView: 4, slidesPerGroup: 4 } }, // 寬螢幕剛好放 4 張
		rewind: true, // 到最後一張再按，會回到第一張
		speed: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 400,
		navigation: { prevEl: '#featuredPrevBtn', nextEl: '#featuredNextBtn' },
		a11y: {
			prevSlideMessage: '上一批精選景點',
			nextSlideMessage: '下一批精選景點',
			slideLabelMessage: '第 {{index}} 個，共 {{slidesLength}} 個',
			wrapperLiveRegion: false, // 天氣更新時不要整區重念一次
		},
	})
}
