import { bootstrapMobileApp } from "@/app/mobile/runtime/bootstrapMobileApp";
import { setDefaultLayoutModePreferenceReader } from "@/packages/core/layout-mode";
import "./styles/globals.css";

const ASTRA_PROJECTA_RUNTIME_KEY = "__astraProjectaRuntime";
const runtimeTarget = globalThis;

/**
 * Experiment: run the Astra shell at every viewport width instead of only
 * below the 1000px auto-mode cutoff. Remove this reader (or return "auto")
 * to restore breakpoint-driven activation.
 */
setDefaultLayoutModePreferenceReader(() => "force-mobile");

function bootstrapRuntime() {
	runtimeTarget[ASTRA_PROJECTA_RUNTIME_KEY]?.dispose?.();
	runtimeTarget[ASTRA_PROJECTA_RUNTIME_KEY] = bootstrapMobileApp();
}

if (document.readyState === "loading") {
	document.addEventListener("DOMContentLoaded", bootstrapRuntime, {
		once: true,
	});
} else {
	bootstrapRuntime();
}
