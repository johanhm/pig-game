// Pig Game MIT adapter, upstream simulation unchanged. Engine::hold follows the game's RPM.
#define FIRING_ORDER_NO_APP
#include "firing-order.cpp"

static std::unique_ptr<Engine> pigEngine;
static std::unique_ptr<Studio> pigStudio;
static float pigBuffer[1024 * 2];

extern "C" {
int pig_init(int variant) {
    // Stable game-facing IDs are decoupled from upstream menu ordering.
    constexpr const char* ids[] = {"hot-hatch-four", "bmw-3.0d-straight-6", "muscle-v8", "rally-five-cylinder", "hot-hatch-four", "semi-truck-diesel"};
    if (variant < 0 || variant >= 6) return 0;
    auto specs = makeEngines();
    const auto selected = std::find_if(specs.begin(), specs.end(), [&](const EngineSpec& spec) { return spec.id == ids[variant]; });
    if (selected == specs.end()) return 0;
    EngineSpec spec = *selected;
    // Pig Game's invented vintage tone: softer and more mechanical than the 240.
    if (variant == 4) {
        spec.deep = 1.12; spec.chatter = 0.24; spec.topRasp = 0.5;
        spec.mechLevel = 0.33; spec.airHz = 6800; spec.crackle = 0.1;
    }
    // A fictional heavy-truck eight-cylinder sound, derived from the upstream
    // truck diesel and automotive V8 pulse arrangement. Not a real Scania tune.
    if (variant == 5) {
        spec.cyl = layout(even(8), {0, 1, 1, 0, 1, 0, 0, 1},
                          {0.40, 0.45, 0.50, 0.42, 0.48, 0.52, 0.44, 0.46});
        spec.deep = 1.3; spec.mechLevel = 0.68;
    }
    pigEngine = std::make_unique<Engine>(spec);
    pigStudio = std::make_unique<Studio>();
    pigStudio->mic.store(static_cast<int>(Mic::Cabin));
    pigEngine->warmStart();
    return 1;
}
void pig_hold(double rpm, double gas, int shifted) {
    if (!pigEngine) return;
    pigEngine->hold(std::clamp(rpm, 550.0, std::min(5500.0, pigEngine->spec.redline)), std::clamp(gas, 0.0, 1.0), false, true, 0.08);
    if (shifted) pigEngine->click(3.0);
}
float* pig_render(int frames) {
    if (!pigEngine || frames < 1 || frames > 1024) return nullptr;
    pigStudio->render(*pigEngine, pigBuffer, frames);
    return pigBuffer;
}
}
