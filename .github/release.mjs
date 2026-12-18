import { readFileSync } from 'node:fs';

const repo = process.env.GITHUB_REPOSITORY;
const tag = process.env.GITHUB_REF_NAME;
if (!/^v\d+\.\d+\.\d+\.\d+$/.test(tag)) throw Error('Expected a four-part version tag');
const sections = readFileSync('CHANGELOG.md','utf8').split(/^## /m).slice(1);
const matches = sections.filter(section => section.split(/\s/)[0] === tag);
if (matches.length !== 1) throw Error('Provide exactly one CHANGELOG.md entry for '+tag);
const [heading,...lines] = matches[0].split(/\r?\n/);
const title = heading.slice(tag.length).replace(/^\s*—\s*/, '').replace(/(?:\s*·\s*)?\d{4}-\d{2}-\d{2}$/, '').trim();
const body = lines.join('\n').trim();
if (!body) throw Error('Empty release notes for '+tag);
const name = 'Vishant OS '+tag+(title ? ' — '+title : '');
if (process.argv.includes('--check')) {
  console.log(name,body.length);
} else {
  const api = 'https://api.github.com/repos/'+repo+'/releases';
  const headers = {Authorization:'Bearer '+process.env.GH_TOKEN,Accept:'application/vnd.github+json','Content-Type':'application/json'};
  const existing = await fetch(api+'/tags/'+tag,{headers});
  if (existing.ok) {
    console.log('Already published:',(await existing.json()).html_url);
  } else {
    if (existing.status !== 404) throw Error('Release lookup failed: '+existing.status);
    const response = await fetch(api,{method:'POST',headers,body:JSON.stringify({
      tag_name:tag,name,body,make_latest:process.env.HISTORICAL_RELEASE === 'true' ? 'false' : 'true'
    })});
    const result = await response.json();
    if (!response.ok) throw Error(response.status+' '+result.message);
    console.log(result.html_url);
  }
}
