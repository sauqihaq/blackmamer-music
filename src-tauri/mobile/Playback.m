#import <AVFoundation/AVFoundation.h>

// Set the playback policy without interrupting other apps on launch.
// WebKit activates the session when a user actually starts media.
void bm_configure_playback(void) {
    @autoreleasepool {
        AVAudioSession *session = [AVAudioSession sharedInstance];
        NSError *error = nil;
        if (![session setCategory:AVAudioSessionCategoryPlayback
                           mode:AVAudioSessionModeDefault
                        options:0 error:&error]) {
            NSLog(@"Blackmamer playback category unavailable: %@", error.localizedDescription);
        }
    }
}
