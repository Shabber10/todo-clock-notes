package com.consistrack.app

import android.view.accessibility.AccessibilityNodeInfo
import java.util.ArrayDeque

data class ShortVideoBlockerConfig(
    val blockYouTubeShorts: Boolean = false,
    val blockInstagramReels: Boolean = false,
    val blockSnapchatSpotlight: Boolean = false,
    val blockFacebookReels: Boolean = false
)

/**
 * Inspects active window view IDs only for supported short-video platforms
 * (YouTube Shorts, Instagram Reels, Snapchat Spotlight, Facebook Reels).
 */
object ShortVideoBlocker {

    private const val MAX_NODES_TO_SCAN = 160

    const val PKG_YOUTUBE = "com.google.android.youtube"
    const val PKG_INSTAGRAM = "com.instagram.android"
    const val PKG_SNAPCHAT = "com.snapchat.android"
    const val PKG_FACEBOOK = "com.facebook.katana"
    const val PKG_FACEBOOK_LITE = "com.facebook.lite"

    private val YOUTUBE_SHORTS_IDS = setOf(
        "com.google.android.youtube:id/reel_watch_fragment_root",
        "com.google.android.youtube:id/reel_recycler",
        "com.google.android.youtube:id/reel_player_page_container",
        "com.google.android.youtube:id/shorts_player_view",
        "com.google.android.youtube:id/reel_progress_bar"
    )

    private val INSTAGRAM_REELS_IDS = setOf(
        "com.instagram.android:id/clips_viewer_view_pager",
        "com.instagram.android:id/clips_video_container",
        "com.instagram.android:id/reel_viewer_root",
        "com.instagram.android:id/clips_swipe_refresh_container"
    )

    private val SNAPCHAT_SPOTLIGHT_IDS = setOf(
        "com.snapchat.android:id/spotlight_view_pager",
        "com.snapchat.android:id/spotlight_player_container",
        "com.snapchat.android:id/opera_page_view_container"
    )

    private val FACEBOOK_REELS_IDS = setOf(
        "com.facebook.katana:id/reels_viewer_container",
        "com.facebook.katana:id/fb_shorts_viewer_container",
        "com.facebook.lite:id/reels_viewer_container"
    )

    fun isTargetPackageEnabled(packageName: String, config: ShortVideoBlockerConfig): Boolean {
        return when (packageName) {
            PKG_YOUTUBE -> config.blockYouTubeShorts
            PKG_INSTAGRAM -> config.blockInstagramReels
            PKG_SNAPCHAT -> config.blockSnapchatSpotlight
            PKG_FACEBOOK, PKG_FACEBOOK_LITE -> config.blockFacebookReels
            else -> false
        }
    }

    /**
     * Returns platform label (e.g. "YouTube Shorts") if a blocked short-video feed is currently open.
     */
    fun detectBlockedShortFeed(
        packageName: String,
        root: AccessibilityNodeInfo?,
        config: ShortVideoBlockerConfig
    ): String? {
        if (root == null || !isTargetPackageEnabled(packageName, config)) {
            return null
        }

        val targetIds = when (packageName) {
            PKG_YOUTUBE -> YOUTUBE_SHORTS_IDS
            PKG_INSTAGRAM -> INSTAGRAM_REELS_IDS
            PKG_SNAPCHAT -> SNAPCHAT_SPOTLIGHT_IDS
            PKG_FACEBOOK, PKG_FACEBOOK_LITE -> FACEBOOK_REELS_IDS
            else -> return null
        }

        val queue = ArrayDeque<AccessibilityNodeInfo>()
        queue.add(root)
        var scanned = 0

        while (queue.isNotEmpty() && scanned < MAX_NODES_TO_SCAN) {
            val node = queue.removeFirst()
            scanned++

            val viewId = node.viewIdResourceName
            if (!viewId.isNullOrEmpty()) {
                if (targetIds.contains(viewId)) {
                    return platformDisplayName(packageName)
                }
                if (packageName == PKG_YOUTUBE && viewId.contains("reel_watch", ignoreCase = true)) {
                    return platformDisplayName(packageName)
                }
                if (packageName == PKG_INSTAGRAM && viewId.contains("clips_viewer", ignoreCase = true)) {
                    return platformDisplayName(packageName)
                }
                if (packageName == PKG_SNAPCHAT && viewId.contains("spotlight", ignoreCase = true)) {
                    return platformDisplayName(packageName)
                }
                if ((packageName == PKG_FACEBOOK || packageName == PKG_FACEBOOK_LITE) &&
                    (viewId.contains("fb_shorts", ignoreCase = true) || viewId.contains("reels_viewer", ignoreCase = true))
                ) {
                    return platformDisplayName(packageName)
                }
            }

            val childCount = node.childCount
            for (i in 0 until childCount) {
                val child = node.getChild(i)
                if (child != null) {
                    queue.add(child)
                }
            }
        }

        return null
    }

    private fun platformDisplayName(packageName: String): String {
        return when (packageName) {
            PKG_YOUTUBE -> "YouTube Shorts"
            PKG_INSTAGRAM -> "Instagram Reels"
            PKG_SNAPCHAT -> "Snapchat Spotlight"
            PKG_FACEBOOK, PKG_FACEBOOK_LITE -> "Facebook Reels"
            else -> "Short Video"
        }
    }
}
