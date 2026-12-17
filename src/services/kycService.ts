import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import type { KycRequestRecord, UserProfile } from '../types';
import { getFirebaseUserEmail, isVerifiedAdminSession } from '../utils/adminAuth';
import { buildDirectChatId, sendChatMessage } from './firestoreService';
import { sendPushNotification } from './pushNotificationService';

const MAX_KYC_IMAGE_DIMENSION = 1040;
const MAX_KYC_DATA_URL_LENGTH = 340_000;

/**
 * Compresses an ID card photo (front or back) cleanly into a crisp JPEG data URL
 * guaranteed to fit inside Firestore document limits without external Storage CORS issues.
 */
export async function compressKycIdCardImage(file: File): Promise<string> {
  if (!file || !file.type.startsWith('image/')) {
    throw new Error('Please upload a valid image file (JPG, PNG, or WebP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Image is too large. Please choose a photo under 15 MB.');
  }

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected ID card photo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode the selected ID card photo.'));
      img.onload = () => {
        try {
          let width = img.naturalWidth || img.width;
          let height = img.naturalHeight || img.height;
          if (!width || !height) {
            reject(new Error('Invalid image dimensions.'));
            return;
          }
          if (width > MAX_KYC_IMAGE_DIMENSION || height > MAX_KYC_IMAGE_DIMENSION) {
            if (width >= height) {
              height = Math.max(1, Math.round((height * MAX_KYC_IMAGE_DIMENSION) / width));
              width = MAX_KYC_IMAGE_DIMENSION;
            } else {
              width = Math.max(1, Math.round((width * MAX_KYC_IMAGE_DIMENSION) / height));
              height = MAX_KYC_IMAGE_DIMENSION;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Image processing is not supported on this device.'));
            return;
          }
          ctx.fillStyle = '#090611';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);

          let quality = 0.8;
          let dataUrl = canvas.toDataURL('image/jpeg', quality);
          while (dataUrl.length > MAX_KYC_DATA_URL_LENGTH && quality > 0.35) {
            quality -= 0.1;
            dataUrl = canvas.toDataURL('image/jpeg', quality);
          }

          if (dataUrl.length > MAX_KYC_DATA_URL_LENGTH) {
            const scale = 0.72;
            canvas.width = Math.max(320, Math.round(width * scale));
            canvas.height = Math.max(200, Math.round(height * scale));
            const ctx2 = canvas.getContext('2d');
            if (ctx2) {
              ctx2.fillStyle = '#090611';
              ctx2.fillRect(0, 0, canvas.width, canvas.height);
              ctx2.drawImage(img, 0, 0, canvas.width, canvas.height);
              dataUrl = canvas.toDataURL('image/jpeg', 0.65);
            }
          }

          if (dataUrl.length > MAX_KYC_DATA_URL_LENGTH) {
            reject(new Error('ID card image could not be compressed enough. Try a clearer, smaller photo.'));
            return;
          }
          resolve(dataUrl);
        } catch (err: any) {
          reject(new Error(err?.message || 'Could not process ID card photo.'));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function normalizeKycRecord(uid: string, raw: Record<string, any>): KycRequestRecord {
  const status: 'pending' | 'approved' | 'rejected' =
    raw.status === 'approved' || raw.status === 'rejected' ? raw.status : 'pending';
  return {
    uid: String(raw.uid || uid),
    displayId: String(raw.displayId || ''),
    userName: String(raw.userName || raw.fullName || 'Lenzo User'),
    username: String(raw.username || ''),
    userEmail: raw.userEmail ? String(raw.userEmail) : undefined,
    userAvatar: String(raw.userAvatar || ''),
    fullName: String(raw.fullName || ''),
    phoneNumber: String(raw.phoneNumber || ''),
    accountNumber: String(raw.accountNumber || ''),
    idCardFrontUrl: String(raw.idCardFrontUrl || ''),
    idCardBackUrl: String(raw.idCardBackUrl || ''),
    status,
    submittedAt: String(raw.submittedAt || new Date().toISOString()),
    submittedAtMillis: Number(raw.submittedAtMillis || Date.now()),
    reviewedAt: raw.reviewedAt ? String(raw.reviewedAt) : undefined,
    reviewedBy: raw.reviewedBy ? String(raw.reviewedBy) : undefined,
    rejectionReason: raw.rejectionReason ? String(raw.rejectionReason) : undefined,
  };
}

/**
 * User submits (or resubmits after rejection) their KYC verification details & ID card photos.
 */
export async function submitKycRequest(
  user: UserProfile,
  payload: {
    fullName: string;
    phoneNumber: string;
    accountNumber: string;
    idCardFrontUrl: string;
    idCardBackUrl: string;
  }
): Promise<{ success: boolean; error?: string }> {
  const authUser = auth.currentUser;
  if (!authUser || authUser.uid !== user.id) {
    return { success: false, error: 'Please sign in to submit KYC verification.' };
  }

  const fullName = payload.fullName.trim().slice(0, 80);
  const phoneNumber = payload.phoneNumber.trim().slice(0, 32);
  const accountNumber = payload.accountNumber.trim().slice(0, 64);
  const idCardFrontUrl = payload.idCardFrontUrl.trim();
  const idCardBackUrl = payload.idCardBackUrl.trim();

  if (fullName.length < 2) {
    return { success: false, error: 'Please enter your full name matching your account title.' };
  }
  if (phoneNumber.length < 7) {
    return { success: false, error: 'Please enter a valid phone number.' };
  }
  if (accountNumber.length < 4) {
    return { success: false, error: 'Please enter your valid bank / JazzCash / Easypaisa account number.' };
  }
  if (!idCardFrontUrl || !idCardBackUrl) {
    return { success: false, error: 'Please upload both Front and Back photos of your ID Card.' };
  }
  if (idCardFrontUrl.length > MAX_KYC_DATA_URL_LENGTH || idCardBackUrl.length > MAX_KYC_DATA_URL_LENGTH) {
    return { success: false, error: 'ID card photos are too large. Please re-select your photos.' };
  }

  const nowIso = new Date().toISOString();
  const nowMillis = Date.now();
  const safeAvatar = String(user.avatar || '').slice(0, 1500);

  try {
    await setDoc(doc(db, 'kyc_requests', user.id), {
      uid: user.id,
      displayId: String(user.displayId || `LP${user.id.slice(0, 6).toUpperCase()}`).slice(0, 32),
      userName: String(user.name || fullName).slice(0, 80),
      username: String(user.username || '').slice(0, 50),
      userEmail: String(user.email || authUser.email || '').slice(0, 120),
      userAvatar: safeAvatar,
      fullName,
      phoneNumber,
      accountNumber,
      idCardFrontUrl,
      idCardBackUrl,
      status: 'pending',
      submittedAt: nowIso,
      submittedAtMillis: nowMillis,
      reviewedAt: '',
      reviewedBy: '',
      rejectionReason: '',
    });

    await updateDoc(doc(db, 'users', user.id), {
      kycStatus: 'pending',
    }).catch(() => {});

    return { success: true };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Could not submit KYC verification. Please try again.',
    };
  }
}

export function subscribeMyKycRequest(
  uid: string,
  onUpdate: (record: KycRequestRecord | null) => void
) {
  if (!uid) {
    onUpdate(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'kyc_requests', uid),
    (snap) => {
      if (snap.exists()) {
        onUpdate(normalizeKycRecord(snap.id, snap.data() as Record<string, any>));
      } else {
        onUpdate(null);
      }
    },
    (err) => {
      console.warn('[KYC] My KYC listener notice:', err);
    }
  );
}

export function subscribeAllKycRequestsForAdmin(
  onUpdate: (requests: KycRequestRecord[]) => void,
  onError?: (msg: string) => void
) {
  const q = query(collection(db, 'kyc_requests'), limit(250));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => normalizeKycRecord(d.id, d.data() as Record<string, any>))
        .sort((a, b) => {
          const rank = (s: KycRequestRecord['status']) =>
            s === 'pending' ? 0 : s === 'rejected' ? 1 : 2;
          const diff = rank(a.status) - rank(b.status);
          if (diff !== 0) return diff;
          return (b.submittedAtMillis || 0) - (a.submittedAtMillis || 0);
        });
      onUpdate(list);
    },
    (err) => {
      onError?.(err?.message || 'Could not load KYC verification requests.');
    }
  );
}

/**
 * Admin approves a user's KYC verification:
 *  1. Marks kyc_requests/{uid} as approved
 *  2. Sets kycVerified = true & kycStatus = 'approved' on users/{uid} AND public_profiles/{uid}
 *  3. Sends an official Inbox DM + Push Notification confirming KYC approval
 */
export async function adminApproveKycRequest(
  req: KycRequestRecord
): Promise<{ success: boolean; error?: string }> {
  if (!isVerifiedAdminSession()) {
    return { success: false, error: 'Super Admin authentication is required.' };
  }
  const adminUid = auth.currentUser?.uid;
  const adminEmail = getFirebaseUserEmail(auth.currentUser) || 'admin@lenzoparty.app';
  if (!adminUid) {
    return { success: false, error: 'Admin session expired. Please sign in again.' };
  }

  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'kyc_requests', req.uid), {
      status: 'approved',
      reviewedAt: nowIso,
      reviewedBy: adminEmail,
      rejectionReason: '',
    });

    await updateDoc(doc(db, 'users', req.uid), {
      kycVerified: true,
      kycStatus: 'approved',
      kycVerifiedAt: nowIso,
    });

    await setDoc(
      doc(db, 'public_profiles', req.uid),
      {
        uid: req.uid,
        displayId: req.displayId || `LP${req.uid.slice(0, 6).toUpperCase()}`,
        name: req.userName || req.fullName || 'Lenzo User',
        kycVerified: true,
        kycStatus: 'approved',
        updatedAtMillis: Date.now(),
      },
      { merge: true }
    ).catch(() => {});

    // Send real Inbox Direct Message so user receives confirmation directly in their Inbox
    if (adminUid !== req.uid) {
      const chatId = buildDirectChatId(adminUid, req.uid);
      await sendChatMessage(chatId, {
        senderId: adminUid,
        senderName: 'Lenzo Party Official',
        senderAvatar: '',
        recipientId: req.uid,
        recipientName: req.userName || req.fullName,
        recipientAvatar: req.userAvatar || '',
        recipientDisplayId: req.displayId || '',
        type: 'text',
        text: `✅ Congratulations ${req.fullName}! Your KYC Verification has been approved by Lenzo Party Admin. Your official KYC Verified badge is now active on your profile DP, and your verified payout account is linked.`,
      }).catch((err) => {
        console.warn('[KYC] Approval inbox DM notice:', err);
      });
    }

    await sendPushNotification({
      targetUserId: req.uid,
      type: 'system',
      title: '✅ KYC Verification Approved',
      message:
        'Your KYC identity verification has been approved! Your official KYC Verified tag is now displayed on your profile DP.',
      senderId: adminUid,
      senderName: 'Lenzo Party Official',
      actionType: 'open_profile',
      targetId: req.uid,
      priority: 'high',
      eventKey: 'kyc_approved',
    }).catch(() => {});

    return { success: true };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Failed to approve KYC verification.',
    };
  }
}

export async function adminRejectKycRequest(
  req: KycRequestRecord,
  reasonInput: string
): Promise<{ success: boolean; error?: string }> {
  if (!isVerifiedAdminSession()) {
    return { success: false, error: 'Super Admin authentication is required.' };
  }
  const adminUid = auth.currentUser?.uid;
  const adminEmail = getFirebaseUserEmail(auth.currentUser) || 'admin@lenzoparty.app';
  if (!adminUid) {
    return { success: false, error: 'Admin session expired. Please sign in again.' };
  }

  const reason = (reasonInput.trim() || 'ID card photos or account details were unclear. Please resubmit clearly.').slice(0, 300);
  const nowIso = new Date().toISOString();

  try {
    await updateDoc(doc(db, 'kyc_requests', req.uid), {
      status: 'rejected',
      reviewedAt: nowIso,
      reviewedBy: adminEmail,
      rejectionReason: reason,
    });

    await updateDoc(doc(db, 'users', req.uid), {
      kycVerified: false,
      kycStatus: 'rejected',
    });

    await setDoc(
      doc(db, 'public_profiles', req.uid),
      {
        uid: req.uid,
        displayId: req.displayId || `LP${req.uid.slice(0, 6).toUpperCase()}`,
        name: req.userName || req.fullName || 'Lenzo User',
        kycVerified: false,
        kycStatus: 'rejected',
        updatedAtMillis: Date.now(),
      },
      { merge: true }
    ).catch(() => {});

    if (adminUid !== req.uid) {
      const chatId = buildDirectChatId(adminUid, req.uid);
      await sendChatMessage(chatId, {
        senderId: adminUid,
        senderName: 'Lenzo Party Official',
        senderAvatar: '',
        recipientId: req.uid,
        recipientName: req.userName || req.fullName,
        recipientAvatar: req.userAvatar || '',
        recipientDisplayId: req.displayId || '',
        type: 'text',
        text: `❌ Your KYC Verification request was not approved. Reason: ${reason}. Please open Settings → KYC Verification to update your details and resubmit clearly.`,
      }).catch(() => {});
    }

    await sendPushNotification({
      targetUserId: req.uid,
      type: 'system',
      title: 'KYC Verification Update',
      message: `Your KYC submission needs attention: ${reason}`,
      senderId: adminUid,
      senderName: 'Lenzo Party Official',
      actionType: 'open_profile',
      targetId: req.uid,
      priority: 'normal',
      eventKey: 'kyc_rejected',
    }).catch(() => {});

    return { success: true };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Failed to reject KYC verification.',
    };
  }
}
