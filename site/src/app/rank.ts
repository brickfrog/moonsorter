import { setShowResultsCallback } from './comparison';
import { setRenderTierListCallback, showResults } from './results';
import { renderTierList } from './tier-list';
import { setupEvents } from './events';
import { initApp } from './init';

// Connect the callbacks between modules
setShowResultsCallback(showResults);
setRenderTierListCallback(renderTierList);

// Setup all event listeners
setupEvents();

// Initialize the application
initApp();
