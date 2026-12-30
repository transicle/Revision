/**
 * Revision frontend UI and ScramJet controller integration.
 */

const { Controller, config } = $scramjetController;

config.scramjetPath = "/scramjet/scramjet.js";
config.injectPath = "/controller/controller.inject.js";
config.wasmPath = "/scramjet/scramjet.wasm";

const DEFAULT_HOME_URL = "https://duckduckgo.com";

let controller;
let frame;
let mountedFrame = false;
let currentTargetUrl = DEFAULT_HOME_URL;

function isPopupMode() {
	const params = new URLSearchParams(location.search);
	return params.get("popup") === "1";
}

function getPopupTarget() {
	const params = new URLSearchParams(location.search);
	return params.get("url") || currentTargetUrl;
}

function buildPopupUrl(targetUrl) {
	const popupUrl = new URL(location.href);
	popupUrl.searchParams.set("popup", "1");
	popupUrl.searchParams.set("url", targetUrl);
	return popupUrl.toString();
}

function resolveInputToUrl(input) {
	const trimmed = String(input || "").trim();
	if (!trimmed) return DEFAULT_HOME_URL;
	if (/\s/.test(trimmed)) {
		return `https://duckduckgo.com/?q=${encodeURIComponent(trimmed)}`;
	}

	if (/^[a-zA-Z][a-zA-Z\d+.-]*:\/\//.test(trimmed)) {
		return trimmed;
	}

	const candidate = `https://${trimmed}`;
	try {
		const parsed = new URL(candidate);
		const hostname = parsed.hostname;
		const isIPv4 = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname);
		const isLocalhost = hostname === "localhost";
		const hasDomainDot = hostname.includes(".");

		if (isIPv4 || isLocalhost || hasDomainDot) {
			return candidate;
		}
	} catch {
		// Fall through to search query.
	}

	return `https://duckduckgo.com/?q=${encodeURIComponent(trimmed)}`;
}

function navigateTo(inputOrUrl) {
	currentTargetUrl = resolveInputToUrl(inputOrUrl);
	const toolbarInput = document.getElementById("search-bar");
	if (toolbarInput) {
		toolbarInput.value = currentTargetUrl;
	}
	frame.go(currentTargetUrl);
}

function getWispUrl() {
	const protocol = location.protocol === "https:" ? "wss" : "ws";
	return globalThis?._CONFIG?.wispurl || `${protocol}://${location.host}/wisp/`;
}

async function waitForControllerOrReady(timeoutMs = 10000) {
	if (navigator.serviceWorker.controller) return;

	const ready = navigator.serviceWorker.ready.then(() => {});
	const controllerChanged = new Promise((resolve) => {
		navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), {
			once: true,
		});
	});
	const timeout = new Promise((resolve) => setTimeout(resolve, timeoutMs));

	await Promise.race([ready, controllerChanged, timeout]);
}

async function initController() {
	const registration = await navigator.serviceWorker.register("/sw.js");
	await waitForControllerOrReady();

	const serviceworker = navigator.serviceWorker.controller ?? registration.active;
	if (!serviceworker) {
		throw new Error("No service worker available for controller initialization.");
	}

	const LibcurlClient = globalThis?.LibcurlTransport?.LibcurlClient;
	if (!LibcurlClient) {
		throw new Error("Libcurl transport is unavailable.");
	}

	controller = new Controller({
		serviceworker,
		transport: new LibcurlClient({
			wisp: getWispUrl(),
		}),
	});

	await controller.wait();
	frame = controller.createFrame();
}

function mountProxyFrame(body, activeFrame, { fullHeight = false } = {}) {
	const frameElement = activeFrame.element;
	if (!frameElement) {
		throw new Error("ScramJet frame element was not created.");
	}

	body.innerHTML = "";
	body.className = "proxy-body";

	frameElement.style.width = "100vw";
	frameElement.style.height = fullHeight ? "100vh" : "calc(100vh - 40px)";
	body.appendChild(frameElement);
}

function showWebContent(body, activeFrame) {
	if (mountedFrame) {
		return;
	}

	mountProxyFrame(body, activeFrame, { fullHeight: false });

	const footer = document.createElement("footer");
	footer.innerHTML = `
		<button id="popout" class="popout-btn" type="button" aria-label="Open current page in new window" title="Open in new window">
			<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
				<path d="M14 3h7v7"></path>
				<path d="M10 14 21 3"></path>
				<path d="M21 14v7h-7"></path>
				<path d="M3 10V3h7"></path>
				<path d="m3 3 7 7"></path>
			</svg>
		</button>
		<form id="toolbar-search-form" class="search-shell">
			<input id="search-bar" class="no-cursor search-bar" autocomplete="off" autocapitalize="off" placeholder="Search DuckDuckGo or enter URL ..." />
		</form>
	`;

	body.appendChild(footer);

	const toolbarForm = document.getElementById("toolbar-search-form");
	const searchInput = document.getElementById("search-bar");
	const popoutButton = document.getElementById("popout");

	if (searchInput) {
		searchInput.value = currentTargetUrl;
	}

	if (toolbarForm && searchInput) {
		toolbarForm.addEventListener("submit", (event) => {
			event.preventDefault();
			navigateTo(searchInput.value);
		});
	}

	if (popoutButton) {
		popoutButton.addEventListener("click", () => {
			const child = window.open(
				buildPopupUrl(currentTargetUrl),
				"_blank",
				"noopener,noreferrer"
			);
			if (child) {
				child.opener = null;
			}
		});
	}

	mountedFrame = true;
}

function startHomepageSearch(inputElement, bodyElement) {
	if (!inputElement || !bodyElement || !frame) {
		throw new Error("Homepage search prerequisites are missing.");
	}

	const nextTarget = resolveInputToUrl(inputElement.value);
	currentTargetUrl = nextTarget;
	showWebContent(bodyElement, frame);
	requestAnimationFrame(() => {
		navigateTo(nextTarget);
	});
}

document.addEventListener("DOMContentLoaded", async () => {
	const searchForm = document.getElementById("primary-search-form");
	const searchInput = document.getElementById("search");
	const body = document.getElementById("app");

	try {
		await initController();
	} catch (error) {
		console.error("Failed to initialize ScramJet controller:", error);
		if (searchInput) {
			searchInput.placeholder = "Initialization failed, check console logs.";
		}
		return;
	}

	if (isPopupMode()) {
		mountProxyFrame(body, frame, { fullHeight: true });
		navigateTo(getPopupTarget());
		return;
	}

	if (!searchForm || !searchInput || !body) {
		console.error("Homepage search input or app container is missing.");
		return;
	}

	searchInput.focus();
	searchForm.addEventListener("submit", (event) => {
		event.preventDefault();
		try {
			startHomepageSearch(searchInput, body);
		} catch (error) {
			console.error("Failed to start web content from homepage search:", error);
		}
	});
});
