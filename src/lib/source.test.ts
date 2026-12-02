import { describe, expect, it } from 'vitest';
import {
  detectSource,
  normalizeSource,
  readSourceCookie,
  sourceFromReferrer,
  sourceFromUserAgent,
  sourceFromUtm,
  sourceLabel,
} from './source';

const HOST = 'badasseugi.com';
const KAKAO_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.4.5';
const INSTA_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 300.0.0.0';

describe('꼬리표 다듬기', () => {
  it('대문자는 낮추고 규칙에 맞는 것만 받습니다', () => {
    expect(normalizeSource(' Insta ')).toBe('insta');
    expect(normalizeSource('blog-3')).toBe('blog-3');
    expect(normalizeSource('블로그')).toBeNull();
    expect(normalizeSource('a b')).toBeNull();
    expect(normalizeSource('x'.repeat(41))).toBeNull();
    expect(normalizeSource('')).toBeNull();
  });
});

describe('짐작하기', () => {
  it('referrer 로 갈래를 가립니다', () => {
    expect(sourceFromReferrer('https://l.instagram.com/?u=x', HOST)).toBe('insta');
    expect(sourceFromReferrer('https://m.blog.naver.com/abc/123', HOST)).toBe('blog');
    expect(sourceFromReferrer('https://search.naver.com/search.naver?q=x', HOST)).toBe('naver');
    expect(sourceFromReferrer('https://www.google.com/', HOST)).toBe('google');
    expect(sourceFromReferrer('https://example.org/', HOST)).toBe('etc');
  });

  it('우리 사이트 안에서 옮겨 다닌 것은 출처가 아닙니다', () => {
    expect(sourceFromReferrer('https://badasseugi.com/login', HOST)).toBeNull();
    expect(sourceFromReferrer('https://www.badasseugi.com/', HOST)).toBeNull();
    expect(sourceFromReferrer('https://badasseugi-wine.vercel.app/', HOST)).toBeNull();
    expect(sourceFromReferrer('not a url', HOST)).toBeNull();
  });

  it('앱 안 브라우저 이름으로 짐작합니다', () => {
    expect(sourceFromUserAgent(KAKAO_UA)).toBe('kakao');
    expect(sourceFromUserAgent(INSTA_UA)).toBe('insta');
    expect(sourceFromUserAgent('Mozilla/5.0 Chrome/120 Safari/537.36')).toBeNull();
  });

  it('꼬리표 → referrer → 앱 이름 순으로 봅니다', () => {
    expect(
      detectSource({ param: 'blog', referrer: 'https://l.instagram.com/', userAgent: KAKAO_UA, ownHost: HOST }),
    ).toBe('blog');
    expect(
      detectSource({ param: '한글', referrer: 'https://l.instagram.com/', userAgent: KAKAO_UA, ownHost: HOST }),
    ).toBe('insta');
    // 카톡 안 브라우저는 referrer 를 지웁니다
    expect(detectSource({ param: null, referrer: null, userAgent: KAKAO_UA, ownHost: HOST })).toBe('kakao');
    expect(detectSource({ param: null, referrer: null, userAgent: null, ownHost: HOST })).toBeNull();
  });
});

describe('utm 꼬리표', () => {
  const utm = (source: string | null, medium: string | null = null, campaign: string | null = null) => ({
    source,
    medium,
    campaign,
  });

  it('네이버 블로그 글 링크는 「블로그 · 글 이름」으로', () => {
    expect(
      sourceFromUtm(utm('naver', 'blog', 'dictation-practice-sentences-grade2')),
    ).toBe('blog-dictation-practice-sentences-grade2');
    expect(sourceLabel('blog-dictation-practice-sentences-grade2')).toBe(
      '블로그 · dictation-practice-sentences-grade2',
    );
  });

  it('흔한 다른 이름은 우리 이름으로 맞춥니다', () => {
    expect(sourceFromUtm(utm('Instagram'))).toBe('insta');
    expect(sourceFromUtm(utm('kakaotalk', null, 'class1'))).toBe('kakao-class1');
    expect(sourceFromUtm(utm('tistory', 'blog'))).toBe('tistory');
  });

  it('길면 자르고, 갈래가 이상하면 출처만 남깁니다', () => {
    const long = sourceFromUtm(utm('naver', 'blog', 'a'.repeat(60)));
    expect(long).toBe(`blog-${'a'.repeat(35)}`);
    expect(sourceFromUtm(utm('naver', 'blog', '받아쓰기'))).toBe('blog');
    expect(sourceFromUtm(utm('네이버'))).toBeNull();
    expect(sourceFromUtm(utm(null, 'blog', 'x'))).toBeNull();
  });

  it('모음 페이지: QR 과 링크를 다른 줄로 셉니다', () => {
    expect(sourceFromUtm(utm('dldurrn', 'qr', 'hub'))).toBe('dldurrn-qr-hub');
    expect(sourceFromUtm(utm('dldurrn', 'link', 'hub'))).toBe('dldurrn-link-hub');
    expect(sourceFromUtm(utm('dldurrn', 'qr'))).toBe('dldurrn-qr');
    // 다른 medium 은 이름을 바꾸지 않습니다
    expect(sourceFromUtm(utm('dldurrn', 'social', 'hub'))).toBe('dldurrn-hub');
  });

  it('맨 주소(/)에서 /try 로 넘어간 뒤에도 같은 꼬리표가 잡힙니다', () => {
    // 프록시는 넘어가기 전 주소의 쿼리로 읽어 그 응답에 쿠키를 얹습니다(proxy.ts)
    const url = new URL('https://badasseugi.com/?utm_source=dldurrn&utm_medium=qr&utm_campaign=hub');
    const q = url.searchParams;
    const found = detectSource({
      param: q.get('from'),
      utm: { source: q.get('utm_source'), medium: q.get('utm_medium'), campaign: q.get('utm_campaign') },
      referrer: null,
      userAgent: null,
      ownHost: HOST,
    });
    expect(found).toBe('dldurrn-qr-hub');
    expect(readSourceCookie(`bs_src=${found}`)).toBe('dldurrn-qr-hub');
  });

  it('from 이 있으면 from 이 이기고, utm 은 referrer 보다 앞섭니다', () => {
    const base = { referrer: 'https://m.blog.naver.com/x/1', userAgent: null, ownHost: HOST };
    expect(detectSource({ ...base, param: 'insta', utm: utm('naver', 'blog', 'p1') })).toBe('insta');
    expect(detectSource({ ...base, param: null, utm: utm('naver', 'blog', 'p1') })).toBe('blog-p1');
    expect(detectSource({ ...base, param: null, utm: utm(null) })).toBe('blog');
  });
});

describe('쿠키와 이름', () => {
  it('쿠키 문자열에서 꺼냅니다', () => {
    expect(readSourceCookie('a=1; bs_src=insta; b=2')).toBe('insta');
    expect(readSourceCookie('a=1')).toBeNull();
    expect(readSourceCookie('bs_src=%EB%B8%94')).toBeNull();
  });

  it('운영 현황에 쓸 이름', () => {
    expect(sourceLabel('insta')).toBe('인스타');
    expect(sourceLabel('blog-3')).toBe('블로그 · 3');
    expect(sourceLabel('mamcafe')).toBe('mamcafe');
    expect(sourceLabel(null)).toBe('모름');
  });
});
