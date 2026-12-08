/**
 * Segment view adapter: enters and exits the segment timeline model.
 *
 * Segment data is composed back into the song on exit; when the piano roll view hands
 * control back, its edits are already in the segments, so capture is skipped.
 */
(function () {
    'use strict';

    var N = window.WebNBS;
    var Views = window.WebNBSViews;
    if (!N || !Views) return;

    Views.register('segment', {
        enter: function (opts) {
            if (N.state.segmentsEditMode) return;
            N.enterSegmentsEditMode(!!(opts && opts.resume));
        },
        exit: function () {
            if (N.state.segmentsEditMode) N.exitSegmentsEditMode();
        },
        // 片段双击进入钢琴窗时由片段视图提供当前片段
        openSegment: function (seg) {
            return Views.openPianoSegment(seg);
        }
    });
})();
