// 動畫：只負責裝飾效果，GSAP 沒載入時網站仍可正常使用
function playTitleBrush() {
	if (!window.gsap) return

	// 使用者在系統設定「減少動態效果」時，不播放動畫
	gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
		// inset(上 右 下 左)：右邊從遮住 100% 變成 0%，看起來就像由左往右畫出來
		gsap.fromTo(
			'.title-brush',
			{ clipPath: 'inset(0% 100% 0% 0%)' },
			{ clipPath: 'inset(0% 0% 0% 0%)', duration: 0.9, delay: 0.4, ease: 'power2.inOut' },
		)
	})
}

playTitleBrush()
