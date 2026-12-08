/**
 * NBS view adapter: exposes the existing NBS editor canvas as a managed view.
 *
 * The heavy rendering still lives in piano_roll.js; this module owns the view lifecycle
 * and guarantees that leaving segment mode does not leave segment-only UI behind.
 */
(function () {
    'use strict';

    var N = window.WebNBS;
    var Views = window.WebNBSViews;
    if (!N || !Views) return;

    Views.register('nbs', {
        enter: function () {
            document.body.classList.remove('segment-edit-mode');
            if (N.state.segmentsEditMode) N.exitSegmentsEditMode();
        },
        exit: function () {}
    });
})();
