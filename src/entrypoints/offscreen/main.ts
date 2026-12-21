// Chrome's offscreen document (ARC-145): it writes the clipboard for Copy URL.

import { answerCopyRequests } from "../../adapters/chrome/offscreen-page";

answerCopyRequests();
