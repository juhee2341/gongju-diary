import { describe, expect, it } from 'vitest';
import { extractCode, normalizeCode } from './code';

describe('normalizeCode — B3', () => {
  it('소문자·공백·하이픈·허용 안 되는 문자(O, I, 0, 1) 정리, 6자 자르기', () => {
    expect(normalizeCode('ab c-d2e9')).toBe('ABCD2E');
    expect(normalizeCode('OI01XYZ')).toBe('XYZ');
    expect(normalizeCode('공주일기 초대 코드 LE3YTP 링크')).toBe('LE3YTP');
  });
});

describe('extractCode — B3 붙여넣기', () => {
  it('공유 문구·링크에서 코드만 뽑는다', () => {
    expect(extractCode('공주일기에서 같이 일기 써요! 초대 코드 MH7K3P gongju://join/MH7K3P')).toBe('MH7K3P');
    expect(extractCode('gongju://join/le3ytp')).toBe('LE3YTP');
    expect(extractCode('  MH7K3P  ')).toBe('MH7K3P');
  });
  it('코드가 없으면 null', () => {
    expect(extractCode('안녕! 오늘 뭐 해?')).toBeNull();
    expect(extractCode('MH7K3')).toBeNull();
    expect(extractCode('OOOOOO')).toBeNull();
  });
});
