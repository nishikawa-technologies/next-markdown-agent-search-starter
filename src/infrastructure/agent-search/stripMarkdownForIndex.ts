/**
 * Markdown から検索用プレーンテキストをざっくり抽出する（完全一致ではない）
 */
export function stripMarkdownForIndex(markdown: string): string {
  let s = markdown;
  // コードフェンス本文を除去（言語宣言行は別扱いで残りがフェンスになる）
  s = s.replace(/```[\s\S]*?```/g, ' ');
  // インラインコードを保持する。後続の Markdown 記号除去から、API パスや
  // 環境変数名のアンダースコア等を保護するため一時トークンで置き換える。
  const inlineCode: string[] = [];
  let tokenPrefix = 'SAZANAMICODETOKEN';
  while (s.includes(tokenPrefix)) {
    tokenPrefix += 'X';
  }
  s = s.replace(/(?<!`)(`+)(?!`)([\s\S]+?)(?<!`)\1(?!`)/g, (_match, _delimiter, code: string) => {
    const token = `${tokenPrefix}${inlineCode.length}END`;
    inlineCode.push(code);
    return token;
  });
  // 画像 ![alt](url)
  s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');
  // リンク [text](url) → text
  s = s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  // ATX見出し
  s = s.replace(/^#{1,6}\s+/gm, ' ');
  // テーブル行のパイプ
  s = s.replace(/\|/g, ' ');
  // HTML ブロック（財務表など）
  s = s.replace(/<[^>]+>/g, ' ');
  // 残記号
  s = s.replace(/[*_>#~=`]/g, ' ');
  s = s.replace(new RegExp(`${tokenPrefix}(\\d+)END`, 'g'), (_match, index: string) => inlineCode[Number(index)] ?? '');
  s = s.replace(/\s+/g, ' ').trim();

  return s;
}
