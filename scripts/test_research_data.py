import unittest
from copy import deepcopy
from research_data import ROOT,load,stats,validate
from build_website import build
from presentation_policy import assert_public_story

class ResearchTests(unittest.TestCase):
    def setUp(self):self.d=load()
    def test_paired_figures(self):
        k=stats(self.d)
        self.assertEqual((k['MAIN_GAP'],k['CD_GAP'],k['CONTEXT_GAIN']),('6.4','4.3','5.2'))
        self.assertEqual((k['TRANSFER_FILE_GAIN'],k['TRANSFER_TOOL_GAIN']),('11.4','6.4'))
    def test_source_versions(self):
        self.assertIn('v2',self.d['sources']['paper']['url'])
        self.assertIn('Table 2',self.d['main']['reference'])
        self.assertFalse(self.d['sources']['additional']['independently_run_verified'])
    def test_conference_citation(self):
        page=build()
        forum='https://openreview.net/forum?id=wc1mFO47j4'
        bib=(ROOT/'assets/camp.bib').read_text(encoding='utf-8').strip()
        self.assertIn(f'href="{forum}">Accepted at ICLR 2027',page)
        self.assertIn('href="assets/camp.bib" download',page)
        self.assertIn(f'<pre id="citation-text">{bib}</pre>',page)
        self.assertIn(bib,(ROOT/'README.md').read_text(encoding='utf-8'))
        self.assertTrue(bib.startswith('@inproceedings{luo2027coding,'))
        self.assertIn('year={2027}',bib)
        self.assertIn('url={'+forum+'}',bib)
        self.assertIn(self.d['project']+': '+self.d['subtitle'],bib)
    def test_robustness_is_already_published(self):
        self.assertEqual(self.d['robustness']['source'],'paper')
        self.assertIn('Appendix D.8',self.d['robustness']['reference'])
    def test_public_page_is_a_story(self):
        text=assert_public_story(build())
        for key in ['Read. Write. Search. Revise.','Erase the memory.','A saved note becomes']:
            self.assertIn(key,text)
    def test_memory_interface_is_the_main_story(self):
        page=build()
        hero=page.split('<section class="hero"',1)[1].split('</section>',1)[0]
        for word in ['Bash','pre-trained','read and write files']:
            self.assertIn(word,hero)
        self.assertLess(page.index('id="idea"'),page.index('id="method"'))
        self.assertLess(page.index('id="method"'),page.index('id="case"'))
        prior=page.split('id="idea"',1)[1].split('</section>',1)[0]
        self.assertIn('Why use Bash for memory?',prior)
        self.assertNotIn('<details',prior)
        for name,files,tools in self.d['prior']['rows']:
            self.assertIn(name,prior)
            for number in (files,tools):
                self.assertIn(f'<strong>{number:.2f}</strong>',prior)
        for rate in self.d['acquisition']['camg']:
            self.assertIn(f'<strong>{rate:.1f}%</strong>',page)
        self.assertIn('Required checkpoint writes do not count.',page)
        self.assertIn('<details class="extra intervention" id="memory">',page)
        self.assertNotIn('shuffled',hero.lower())
    def test_film_and_motion_fallback(self):
        page=build()
        self.assertIn('href="assets/camg-rl.mp4"',page)
        self.assertIn('poster="assets/memory.webp"',page)
        self.assertNotIn(' autoplay',page)
        self.assertIn('src="assets/overview.vtt"',page)
        self.assertIn('src="assets/zh.vtt"',page)
        self.assertIn('datetime="PT48S"',page)
        self.assertIn('id="film-quality"',page)
        self.assertIn('id="film-language"',page)
    def test_film_playlist_and_languages(self):
        assets=ROOT/'assets'
        folder=assets/'film'
        playlist=(folder/'continuation.m3u8').read_text().splitlines()
        fragments=[s for s in playlist if s.endswith('.m4s')]
        self.assertEqual(fragments,[f'{i:02d}.m4s' for i in range(24)])
        self.assertEqual(playlist.count('#EXTINF:2.000000,'),24)
        self.assertIn('#EXT-X-MAP:URI="init.mp4"',playlist)
        for source in ['init.mp4']+fragments:
            self.assertGreater((folder/source).stat().st_size,1000)
        def timing(name):
            return [line for line in (assets/name).read_text().splitlines() if ' --> ' in line]
        self.assertEqual(timing('zh.vtt'),timing('overview.vtt'))
        self.assertEqual(len(timing('zh.vtt')),12)
    def test_narrated_film_subtitles(self):
        self.assertIn('English narration, music and stereo effects',build())
        cues=(ROOT/'assets/overview.vtt').read_text().strip().split('\n\n')[1:]
        self.assertEqual(cues[0].splitlines()[-1],'What if the best memory interface was already there?')
        self.assertIn('read and write files in Bash',cues[1])
        self.assertIn('Reinforcement learning',cues[8])
        self.assertTrue(cues[-1].endswith('This is Coding Agent Memory Post-training.'))
    def test_tool_comparison_uses_same_base_results(self):
        scores={row[0]:row[-1] for row in self.d['main']['rows']}
        self.assertIn(f"+{scores['CAMG-RL']-scores['AgeMem']:.1f} pp",build())
    def test_hidden_line_breaks_keep_word_spacing(self):
        # Mobile hides selected br elements; adjacent words must still separate.
        self.assertNotRegex(build(), r'<br>(?=\S)')
    def test_report_prose_rejected_even_in_details(self):
        for phrase in ['Two evidence versions','Across five training runs','Raw run receipts were not independently re-verified','Published results','95% confidence interval']:
            with self.subTest(phrase=phrase):
                with self.assertRaises(AssertionError):
                    assert_public_story('<details><summary>More</summary><p>'+phrase+'</p></details>')
    def test_story_keeps_comparison_conditions(self):
        text=assert_public_story(build())
        self.assertIn('task-execution policy is held fixed',text)
        self.assertIn('different context-management strategies',text)
        self.assertIn('real training episode',text)
    def test_external_values_come_from_shared_data(self):
        html=build()
        for value in ['7.6','15.8','14.8','27.6','4.5','9.1']:
            self.assertIn('<strong>'+value+'</strong>',html)
    def test_no_unverified_quality_panel(self):self.assertNotIn('quality_rows',self.d['transfer'])
    def test_wrong_domain_rejected(self):
        other=deepcopy(self.d);other['domains'][-1]='Visual'
        with self.assertRaises(AssertionError):validate(other)
    def test_missing_numeric_cell_rejected(self):
        other=deepcopy(self.d);other['main']['rows'][0].pop()
        with self.assertRaises(AssertionError):validate(other)
    def test_unresolved_tokens(self):self.assertNotIn('{{',build())
    def test_original_anchors(self):
        page=build()
        for name in ['top','idea','gym','method','evidence','paper']:self.assertIn('id="'+name+'"',page)
    def test_intervention_negative(self):
        for row in self.d['intervention']['rows']:
            self.assertLess(row[1],0);self.assertLess(row[2],0)
    def test_standard_deviation_not_ci(self):
        self.assertIn('not confidence',self.d['robustness']['boundary'])
        self.assertEqual(self.d['robustness']['runs_per_method'],5)
    def test_all_results_without_javascript(self):
        html=build()
        for name in ['Qwen3.5-4B','CompactionRL','AgeMem','CAMG-RL','Claude Code']:
            self.assertIn(name,html)
        for panel in ['case-write','case-read','case-test']:self.assertIn('id="'+panel+'"',html)

if __name__=='__main__':unittest.main()
