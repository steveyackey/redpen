// The one thing added to redpen's editor: which repository and branch this is, and how to change it.
const ask = async (action, body) => {
  const response = await fetch('/_web/api/' + action, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { 'X-Redpen-Edit': '1' } });
  const answer = await response.json();
  if (!response.ok) throw new Error(answer.error);
  return answer;
};
const { repo, branch } = await ask('place');
const select = document.createElement('select');
select.id = 'branch';
select.title = 'Branch of ' + repo;
select.setAttribute('aria-label', 'Branch of ' + repo);
select.style.cssText = 'font:inherit;max-width:12rem;padding:.25rem .5rem;border:1px solid #8886;border-radius:.5rem;background:transparent;color:inherit';
select.append(new Option('⎇ ' + branch, branch));
document.querySelector('#publish').before(select);
document.title = branch + ' · ' + repo;
ask('branches').then(({ branches }) => select.append(...branches.filter((name) => name !== branch).map((name) => new Option(name, name))), () => {});
select.onchange = async () => {
  select.disabled = true;
  try { await ask('branch', { branch: select.value }); location.href = '/_redpen/edit'; } catch (error) {
    alert(error.message);
    select.value = branch;
    select.disabled = false;
  }
};
