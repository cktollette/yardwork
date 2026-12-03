import {
  FEEDBACK_EMAIL,
  buildFeedbackMailto,
  feedbackBody,
  feedbackDiagnosticsLine,
} from './feedback';

const context = { appVersion: '1.0.0', osName: 'iOS', osVersion: '18.2' };

describe('feedback mailto', () => {
  it('builds the diagnostics line with the ASCII separator', () => {
    expect(feedbackDiagnosticsLine(context)).toBe('Klippa 1.0.0 - iOS 18.2');
  });

  it('carries the build number when the binary reports one', () => {
    expect(feedbackDiagnosticsLine({ ...context, buildNumber: '18' })).toBe(
      'Klippa 1.0.0 (18) - iOS 18.2',
    );
    expect(feedbackBody({ ...context, buildNumber: '18' })).toBe(
      '\r\n\r\n\r\n--\r\nKlippa 1.0.0 (18) - iOS 18.2',
    );
  });

  it('falls back to the version alone with no build number', () => {
    for (const buildNumber of [null, undefined, '', '  ']) {
      expect(feedbackDiagnosticsLine({ ...context, buildNumber })).toBe('Klippa 1.0.0 - iOS 18.2');
    }
  });

  it('leaves room to type above the diagnostics line', () => {
    expect(feedbackBody(context)).toBe('\r\n\r\n\r\n--\r\nKlippa 1.0.0 - iOS 18.2');
  });

  it('addresses the public contact address with an encoded subject and body', () => {
    const url = buildFeedbackMailto(context);
    expect(url.startsWith(`mailto:${FEEDBACK_EMAIL}?subject=Klippa%20feedback&body=`)).toBe(true);
    const body = decodeURIComponent(url.split('&body=')[1]);
    expect(body).toBe(feedbackBody(context));
    // Nothing raw that would break the query string.
    expect(url.split('?')[1]).not.toMatch(/\s/);
    expect(url).toContain('%0D%0A');
  });

  it('encodes characters that would otherwise split the query', () => {
    const url = buildFeedbackMailto({ appVersion: '1.0.0&x=1', osName: 'iOS', osVersion: '18 #2' });
    expect(url.match(/&/g)).toHaveLength(1); // only the subject/body separator
    expect(url).not.toContain('#');
  });

  it('is ASCII only', () => {
    expect(buildFeedbackMailto(context)).toMatch(/^[\x20-\x7E]+$/);
    expect(feedbackBody(context)).toMatch(/^[\x0A\x0D\x20-\x7E]+$/);
  });
});
