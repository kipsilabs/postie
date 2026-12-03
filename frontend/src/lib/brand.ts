import defaultLogo from "$lib/assets/images/logo.png";
import macMark from "$lib/assets/images/postie-mark-macos.png";
import { getPlatform } from "$lib/stores/platform";

const { os, desktop } = getPlatform();
export const postieLogo = desktop && os === "mac" ? macMark : defaultLogo;
