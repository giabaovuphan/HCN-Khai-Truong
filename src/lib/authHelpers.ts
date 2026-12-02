export function extractFirebaseAuthErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && typeof (error as { code?: unknown }).code === 'string') {
    return (error as { code: string }).code.trim().toLowerCase();
  }
  const message = error instanceof Error ? error.message : String(error ?? '');
  const match = message.match(/\b(auth\/[a-z0-9-]+)\b/i);
  return match ? match[1].toLowerCase() : '';
}

export function mapFirebaseAuthErrorToVietnamese(error: unknown): string {
  const code = extractFirebaseAuthErrorCode(error);
  const rawMessage = error instanceof Error ? error.message : String(error ?? '');

  if (code === 'auth/popup-blocked') {
    return 'Trình duyệt đang chặn cửa sổ đăng nhập Google. Vui lòng cho phép mở pop-up cho trang này rồi thử lại.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất. Vui lòng thử lại.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Tên miền hiện tại chưa được cấp phép OAuth trong Firebase Console (Authorized domains). Vui lòng liên hệ Quản trị viên.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Không thể kết nối máy chủ xác thực Google. Vui lòng kiểm tra kết nối mạng và thử lại.';
  }
  if (code === 'auth/user-disabled') {
    return 'Tài khoản Google này hiện đang bị tạm khóa trên hệ thống xác thực.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'Email này đã được liên kết với một phương thức đăng nhập khác.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Bạn đã thử đăng nhập quá nhiều lần liên tiếp. Vui lòng đợi ít phút rồi thử lại.';
  }
  if (code === 'auth/user-token-expired' || code === 'auth/invalid-user-token') {
    return 'Phiên đăng nhập Google đã hết hạn. Vui lòng đăng nhập lại.';
  }

  return rawMessage.trim() || 'Đăng nhập Google thất bại. Vui lòng thử lại.';
}

export async function fetchWithFreshIdTokenRetry(
  url: string,
  options: RequestInit = {},
  getToken?: (forceRefresh?: boolean) => Promise<string | null | undefined>,
  fetchImpl: typeof fetch = fetch
): Promise<Response> {
  const buildHeaders = async (forceRefresh: boolean): Promise<Headers> => {
    const headers = new Headers(options.headers || {});
    if (!headers.has('Content-Type') && options.body) {
      headers.set('Content-Type', 'application/json');
    }
    if (getToken) {
      const token = await getToken(forceRefresh);
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    }
    return headers;
  };

  const firstResp = await fetchImpl(url, {
    ...options,
    headers: await buildHeaders(false),
  });

  if (firstResp.status === 401 && getToken) {
    const refreshedToken = await getToken(true).catch(() => null);
    if (refreshedToken) {
      return fetchImpl(url, {
        ...options,
        headers: await buildHeaders(true),
      });
    }
  }

  return firstResp;
}
