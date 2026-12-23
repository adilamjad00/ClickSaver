import { SITE_URL } from '../shared/pro';
import { Mark, RepeatArt } from '../ui/common';
import { usePage } from './page';

export function Welcome() {
  const { data } = usePage();
  return (
    <main className="welcome">
      <a className="brand" href="#shortcuts"><Mark /><span>ClickSaver</span></a>
      <h1>Do it {data.settings.repeats} times. Then never again.</h1>
      <p className="lead">There is no record button. Work as usual, and when ClickSaver sees the same clicks for the {['', '', 'second', 'third', 'fourth', 'fifth'][data.settings.repeats]} time it offers to do them for you.</p>
      <RepeatArt />
      <ol className="how-to">
        <li><h2>Pin it</h2><p>Press the puzzle piece in Chrome’s toolbar, then the pin next to ClickSaver. Or open it any time with <kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>K</kbd>.</p></li>
        <li><h2>Turn it on for one site</h2><p>Open a site where you repeat yourself, press the ClickSaver button and choose “Enable on this site”. It sees nothing anywhere else.</p></li>
        <li><h2>Do your task as usual</h2><p>A pause or going back to where you started ends one round. After {data.settings.repeats} rounds a small card asks if you want to save it.</p></li>
        <li><h2>Press Run</h2><p>Next time, open ClickSaver on that page and press Run. If the page looks different it stops and asks.</p></li>
      </ol>
      <div className="actions">
        <a className="button primary" href={`${SITE_URL}/practice/`} target="_blank" rel="noreferrer">Try it on the practice site</a>
        <a className="button ghost" href="#shortcuts">Go to the dashboard</a>
      </div>
      <section className="promise">
        <h2>What it never does</h2>
        <ul>
          <li>Read what you type, or your passwords.</li>
          <li>Send, pay, publish or delete for you. It points at that button and you press it.</li>
          <li>Run by itself. Every run starts with your click.</li>
          <li>Send your activity anywhere. There is no account and no tracking.</li>
        </ul>
      </section>
    </main>
  );
}
