package model

import (
	"net/url"
	"strings"
)

const (
	MediaPermissionUnreviewed     = "unreviewed"
	MediaPermissionRevoked        = "revoked"
	MediaPermissionRemoteDisplay  = "remote_display"
	MediaPermissionDisplayAndCopy = "display_and_copy"
)

// MediaObjectBaseURL is the R2 public origin that bare stored object keys
// (musebooks/covers/<hash>.jpg) live under. main sets it from config.
var MediaObjectBaseURL string

// StoredMediaURL turns a bare R2 object key into its public URL; any other
// value is returned unchanged. Imports record edition covers as keys.
func StoredMediaURL(raw string) string {
	key := strings.TrimSpace(raw)
	if MediaObjectBaseURL == "" || !strings.HasPrefix(key, "musebooks/covers/") || strings.Contains(key, "..") || strings.Contains(key, "://") {
		return raw
	}
	return strings.TrimRight(MediaObjectBaseURL, "/") + "/" + key
}

func validPublicMediaURL(raw string) bool {
	parsed, err := url.Parse(strings.TrimSpace(raw))
	return err == nil && parsed.Scheme == "https" && parsed.Host != "" && parsed.User == nil
}

// PublicMediaURL returns the image MuseBooks displays for an asset. A reviewed
// record decides the delivery method; an asset not yet reviewed shows the
// copy MuseBooks stored, and a revoked asset shows nothing.
func PublicMediaURL(asset CatalogMedia) string {
	if asset.PermissionScope == MediaPermissionUnreviewed {
		return ApprovedImageURL(StoredMediaURL(asset.StorageURL), asset.PermissionScope)
	}
	if asset.PermissionReviewedAt == nil || asset.PermissionReviewedAt.IsZero() ||
		!validPublicMediaURL(asset.SourceURL) || !validPublicMediaURL(asset.PermissionEvidenceURL) ||
		!validPublicMediaURL(asset.OriginalURL) || !validPublicMediaURL(asset.StorageURL) {
		return ""
	}
	switch asset.PermissionScope {
	case MediaPermissionRemoteDisplay:
		// This scope permits displaying only the exact remote image. It cannot
		// authorize a mirrored copy, resized Worker response, or thumbnail. A
		// configured R2 URL may still be signed for direct delivery of that URL.
		if asset.OriginalURL != asset.StorageURL {
			return ""
		}
		return ApprovedImageURL(asset.OriginalURL, asset.PermissionScope)
	case MediaPermissionDisplayAndCopy:
		return ApprovedImageURL(asset.StorageURL, asset.PermissionScope)
	default:
		return ""
	}
}

// ApprovedImageURL applies response-time URL handling after a repository has
// selected an asset whose permission scope and evidence passed its query.
func ApprovedImageURL(raw, scope string) string {
	if scope == MediaPermissionUnreviewed {
		raw = StoredMediaURL(raw)
	}
	if !validPublicMediaURL(raw) || IsWarningCover(raw) {
		return ""
	}
	switch scope {
	case MediaPermissionRemoteDisplay:
		return PublicCoverURL(raw)
	case MediaPermissionDisplayAndCopy, MediaPermissionUnreviewed:
		return PublicCoverURL(raw)
	default:
		return ""
	}
}

func permittedPrimaryCover(media []CatalogMedia, canonicalURL string) string {
	for _, asset := range media {
		if !asset.IsPrimary || (asset.MediaType != "cover" && asset.MediaType != "publisher_cover") {
			continue
		}
		if canonicalURL != "" && canonicalURL != asset.StorageURL && canonicalURL != StoredMediaURL(asset.StorageURL) && canonicalURL != asset.OriginalURL {
			continue
		}
		if imageURL := PublicMediaURL(asset); imageURL != "" {
			return imageURL
		}
	}
	return ""
}
